# SPDX-License-Identifier: GPL-2.0-or-later
"""Sanity checks for .gitlab-ci.yml: it parses, its stages exist, `needs` and `extends` name real jobs, every
job has a runner (an image on Linux, the `windows` tag on Windows), and every job of the GitHub ci.yml has a
GitLab counterpart. Skips when PyYAML is not installed (CI installs it)."""
import re
import unittest
from pathlib import Path

try:
    import yaml
except ImportError:  # pragma: no cover
    yaml = None

ROOT = Path(__file__).resolve().parents[1]
GITLAB = ROOT / ".gitlab-ci.yml"
GITHUB_CI = ROOT / ".github/workflows/ci.yml"
RESERVED = {"stages", "workflow", "variables", "default", "include", "image", "services", "cache",
            "before_script", "after_script"}
JOB_KEYS = {"extends", "stage", "needs", "image", "tags", "script", "before_script", "after_script", "rules",
            "variables", "timeout", "cache", "artifacts", "interruptible", "allow_failure", "retry", "when",
            "environment", "dependencies", "services", "resource_group", "coverage", "parallel"}
# GitHub job -> GitLab job, where the name differs or the matrix splits in two.
RENAMED = {"rust-package-tools": ["rust-package-tools", "rust-package-tools-windows"]}


@unittest.skipIf(yaml is None, "PyYAML is not installed")
class GitLabCi(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = yaml.safe_load(GITLAB.read_text(encoding="utf-8"))
        cls.jobs = {k: v for k, v in cls.doc.items() if k not in RESERVED and isinstance(v, dict)}
        cls.visible = {k: v for k, v in cls.jobs.items() if not k.startswith(".")}

    def resolved(self, name, seen=()):
        """A job's keys with `extends` applied (later parents win, the job itself last; top-level keys replace)."""
        job = self.jobs[name]
        out = {}
        parents = job.get("extends", [])
        for parent in [parents] if isinstance(parents, str) else parents:
            self.assertIn(parent, self.jobs, f"{name} extends unknown {parent}")
            self.assertNotIn(parent, seen, f"extends cycle at {parent}")
            out.update(self.resolved(parent, seen + (name,)))
        out.update({k: v for k, v in job.items() if k != "extends"})
        return out

    def test_stages_exist(self):
        stages = self.doc["stages"]
        self.assertEqual(len(stages), len(set(stages)))
        for name, job in self.visible.items():
            self.assertIn(self.resolved(name).get("stage", "test"), stages, name)

    def test_job_keys_are_known(self):
        for name, job in self.jobs.items():
            self.assertLessEqual(set(job) - JOB_KEYS, set(), name)

    def test_needs_refer_to_real_jobs(self):
        for name in self.visible:
            needs = self.resolved(name).get("needs", [])
            for need in needs:
                target = need["job"] if isinstance(need, dict) else need
                self.assertIn(target, self.visible, f"{name} needs unknown {target}")
                self.assertNotEqual(target, name)

    def test_every_job_has_a_script_and_a_runner(self):
        for name in self.visible:
            job = self.resolved(name)
            self.assertTrue(job.get("script"), f"{name} has no script")
            if "windows" in job.get("tags", []):
                self.assertNotIn("image", job, f"{name}: a Windows shell job takes no image")
            else:
                self.assertTrue(job.get("image") or self.doc.get("default", {}).get("image"), f"{name} names no image")

    def test_windows_jobs_do_not_install_tools(self):
        for name in self.visible:
            job = self.resolved(name)
            if "windows" not in job.get("tags", []):
                continue
            text = yaml.safe_dump(job)
            self.assertNotRegex(text, r"choco|winget|scoop", name)

    def test_extends_refer_to_real_jobs(self):
        for name in self.jobs:
            self.resolved(name)

    def test_workflow_rules_avoid_duplicate_pipelines(self):
        text = yaml.safe_dump(self.doc["workflow"])
        self.assertIn("merge_request_event", text)
        self.assertIn("CI_OPEN_MERGE_REQUESTS", text)
        self.assertEqual(self.doc["workflow"]["auto_cancel"]["on_new_commit"], "interruptible")
        self.assertTrue(self.doc["default"]["interruptible"])

    @unittest.skipUnless(GITHUB_CI.exists(), "the GitHub workflow is not in this checkout")
    def test_every_github_ci_job_has_a_gitlab_job(self):
        github = yaml.safe_load(GITHUB_CI.read_text(encoding="utf-8"))["jobs"]
        for job in github:
            for want in RENAMED.get(job, [job]):
                self.assertIn(want, self.visible, f"GitHub job {job} has no GitLab job {want}")
        # The Windows halves run on the windows runner, the rest on Linux.
        for name in self.visible:
            tags = self.resolved(name).get("tags", [])
            self.assertEqual("windows" in tags, name.endswith("-windows"), name)

    def test_inputs_runs_only_on_merge_requests(self):
        rules = self.resolved("inputs")["rules"]
        live = [r for r in rules if r.get("when") != "never"]
        self.assertEqual(len(live), 1)
        self.assertEqual(live[0]["if"], '$CI_PIPELINE_SOURCE == "merge_request_event"')

    def test_linux_release_build_does_not_leave_its_directory(self):
        # All script items of a job share one shell, so a bare `cd` leaks into the later items.
        for item in self.resolved("linux-release")["script"]:
            for line in item.splitlines():
                if re.match(r"\s*cd\s", line):
                    self.fail(f"bare cd in linux-release: {line.strip()}")
        text = yaml.safe_dump(self.resolved("linux-release")["script"])
        self.assertIn("( cd ps4/d1-server && cargo build --release )", text.replace("\n", " "))

    def test_windows_native_check_is_only_where_it_is_needed(self):
        for name in self.visible:
            job = self.resolved(name)
            if "windows" in job.get("tags", []):
                has = "protoc --version" in yaml.safe_dump(job.get("before_script"))
                self.assertEqual(has, name == "rust-workspace-windows", name)

    def test_windows_jobs_exist_only_on_protected_refs(self):
        # The Windows runner takes protected refs only; a Windows job in a merge request pipeline would wait
        # forever and, with "pipelines must succeed", block the merge.
        guard = {"if": '$CI_COMMIT_REF_PROTECTED != "true"', "when": "never"}
        for name in self.visible:
            job = self.resolved(name)
            if "windows" in job.get("tags", []):
                self.assertEqual(job["rules"][0], guard, name)
                self.assertEqual(job["rules"][1:], self.jobs[".on_ci"]["rules"], name)

    def test_windows_jobs_pick_python_3_14(self):
        # The shared Windows runner's default `python` is another project's 3.13; ours is 3.14, as on GitHub.
        for name in self.visible:
            job = self.resolved(name)
            if "windows" in job.get("tags", []):
                for item in job.get("script", []):
                    for line in item.splitlines():
                        self.assertNotRegex(line, r"(^|[\s;(])python(\.exe)?\s", f"{name}: {line.strip()}")

    def test_cargo_home_is_not_set_for_windows_jobs(self):
        self.assertNotIn("CARGO_HOME", self.doc.get("variables", {}))
        for name in self.visible:
            job = self.resolved(name)
            if "windows" in job.get("tags", []):
                self.assertNotIn("CARGO_HOME", job.get("variables", {}), name)

    def test_release_discovery_survives_no_match(self):
        text = yaml.safe_dump(self.resolved("linux-release")["script"])
        self.assertEqual(text.count("|| true)"), 4)  # the fetch and the three greps

    def test_conventions_runs_only_on_merge_requests(self):
        self.assertIn("merge_request_event", yaml.safe_dump(self.resolved("conventions")["rules"]))
        self.assertIn("check_pr.py", yaml.safe_dump(self.resolved("conventions")["script"]))

    def test_linux_release_is_tag_only_and_exposes_the_zip(self):
        job = self.resolved("linux-release")
        self.assertIn("CI_COMMIT_TAG", yaml.safe_dump(job["rules"]))
        self.assertIn("ProjectTiger-linux-*.zip", job["artifacts"]["paths"])
        self.assertFalse(job["interruptible"])

    def test_scheduled_job_skips_without_token(self):
        job = self.resolved("weekly-release")
        self.assertIn("schedule", yaml.safe_dump(job["rules"]))
        text = yaml.safe_dump(job["script"])
        self.assertIn("GITLAB_TOKEN", text)
        self.assertRegex(text, r"-z .*GITLAB_TOKEN")

    def test_no_secrets_or_local_paths(self):
        text = GITLAB.read_text(encoding="utf-8")
        self.assertNotRegex(text, r"glpat-[A-Za-z0-9_-]{20}")
        self.assertNotRegex(text, r"(?i)\b[a-z]:[\\/]+(users|d1)\b")
        self.assertNotRegex(text, r"\b(10|192\.168)\.\d+\.\d+")

    def test_merge_request_templates_and_owners_exist(self):
        self.assertTrue((ROOT / ".gitlab/merge_request_templates/Default.md").exists())
        self.assertTrue((ROOT / ".gitlab/CODEOWNERS").exists())
        forms = sorted(p.stem for p in (ROOT / ".github/ISSUE_TEMPLATE").glob("*.yml") if p.stem != "config")
        have = sorted(p.stem.replace("_", "-") for p in (ROOT / ".gitlab/issue_templates").glob("*.md"))
        self.assertEqual([f.replace("_", "-") for f in forms], have)
        for path in (ROOT / ".gitlab/issue_templates").glob("*.md"):
            self.assertRegex(path.read_text(encoding="utf-8"), re.compile(r"^/label ~\w+$", re.M), path.name)


if __name__ == "__main__":
    unittest.main()
