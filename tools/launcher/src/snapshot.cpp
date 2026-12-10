// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe --snapshot (see snapshot.h). A hidden window gives the Direct3D 11 device and Dear ImGui their surface; each
// screen is drawn from sample data below, copied out of the back buffer (never presented) and written as a PNG by WIC
// (part of Windows). No session starts and nothing is read from or written to paths.json, launcher.env or the dump.
#include "snapshot.h"

#include <objbase.h>
#include <wincodec.h>

#include <algorithm>
#include <cstdio>
#include <functional>
#include <string>
#include <vector>

#include "d1l/hosted.h"
#include "account_ui.h"
#include "destiny_settings.h"
#include "activity_picker.h"
#include "d1l/activities.h"
#include "d1l/terms.h"
#include "d1l/what_works.h"
#include "home_ui.h"
#include "terms_ui.h"
#include "report_upload.h"
#include "setup_wizard.h"
#include "ui_controls.h"
#include "ui_draw.h"
#include "ui_gfx.h"
#include "win_util.h"

namespace d1snap {
namespace {

using d1lw::widen;

// --- sample data ------------------------------------------------------------------------------------------------

d1l::CheckResult chk(const char* id, bool ok, const char* detail, const char* fix = "") { return {id, ok, detail, fix}; }

// What the setup script reports once everything is in place. Paths and byte counts are round design-review placeholders, not real file sizes.
std::vector<d1l::CheckResult> allPassing() {
    return {chk("pwsh", true, "PowerShell 7.4.6 (Core)"),
            chk("game", true, "<Downloads>\\CUSA00219"),
            chk("eboot_pin", true, "build 56578 (update 01.33): 12345678 bytes, pin ok"),
            chk("param_sfo", true, "<Downloads>\\CUSA00219\\sce_sys\\param.sfo (CUSA00219, update 01.33)"),
            chk("packages", true, "3 package file(s) in <Downloads>\\CUSA00219\\packages"),
            chk("manifest", true, "<Data>\\manifest.bin, pin ok (123456 bytes)"),
            chk("eboot_elf", true, "<Data>\\eboot.elf, pin ok (12345678 bytes)"),
            chk("emulator", true, "<Release>\\bin\\shadPS4\\shadPS4.exe"),
            chk("emulator_config", true, "<Release>\\bin\\shadPS4\\user\\config.json has the settings"),
            chk("servers", true, "all 4 servers in <Release>\\bin\\servers"),
            chk("network", true, "lab network ready (adapter, firewall block, hosts)")};
}

// A tester part-way: the dump is found, nothing prepared, no network.
std::vector<d1l::CheckResult> mixed() {
    std::vector<d1l::CheckResult> c = allPassing();
    c[5] = chk("manifest", false, "missing <Data>\\manifest.bin", "Press Prepare game data.");
    c[6] = chk("eboot_elf", false, "missing <Data>\\eboot.elf", "Press Prepare game data.");
    c[10] = chk("network", false, "failing: adapter KM-TEST Loopback Adapter is missing; firewall block is missing",
                "Run tools\\ps4_setup\\d1-lab-net.cmd as administrator once.");
    return c;
}

std::vector<d1l::CheckResult> noGame() {
    std::vector<d1l::CheckResult> c = allPassing();
    c[1] = chk("game", false, "D1_GAME is not set", "Choose your game dump folder.");
    c[2] = chk("eboot_pin", false, "no D1_GAME folder to read eboot.bin from", "Choose your game dump folder.");
    c[3] = chk("param_sfo", false, "no D1_GAME folder", "Choose your game dump folder.");
    c[4] = chk("packages", false, "no D1_GAME folder", "Choose your game dump folder.");
    c[5] = chk("manifest", false, "missing <Data>\\manifest.bin", "Press Prepare game data.");
    c[6] = chk("eboot_elf", false, "missing <Data>\\eboot.elf", "Press Prepare game data.");
    c[10] = chk("network", false, "failing: adapter KM-TEST Loopback Adapter is missing", "Run tools\\ps4_setup\\d1-lab-net.cmd as administrator once.");
    return c;
}

d1l_wizard::Summary summaryFor(const std::vector<d1l::CheckResult>& checks, bool checked = true) {
    d1l_wizard::Summary s;
    if (!checked) return s;
    s.next = d1l::nextStepFor(checks, true);
    s.total = static_cast<int>(checks.size());
    s.passed = static_cast<int>(d1l::passedCount(checks));
    for (const d1l::CheckResult& c : checks) {
        if (!c.ok) s.failed.push_back(d1l::plainCheckLabel(c.id));
        if (c.ok && c.id == "param_sfo") s.dumpTitleId = d1l::titleIdFromParamSfoDetail(c.detail);
    }
    s.state = d1l::allChecksPassed(checks, 0) ? d1l_wizard::Summary::State::Complete : d1l_wizard::Summary::State::Needed;
    return s;
}

// The hosted servers' list (rule E): pwsh, game, eboot_pin, param_sfo, packages, emulator, emulator_config, relay. Made-up details.
std::vector<d1l::CheckResult> hostedList() {
    std::vector<d1l::CheckResult> c;
    for (const d1l::CheckResult& r : allPassing()) {
        if (r.id != "manifest" && r.id != "eboot_elf" && r.id != "servers" && r.id != "network") c.push_back(r);
    }
    c.push_back(chk("relay", true, "<Release>\\bin\\servers\\d1-relay.exe"));
    return c;
}

d1l_wizard::Summary hostedSummary(const std::vector<d1l::CheckResult>& checks, bool keyOk) {
    d1l_wizard::Summary s;
    s.hosted = true;
    s.next = d1l::nextStepFor(checks, true, !keyOk);
    const d1l::CheckCount n = d1l::countChecks(checks, true, keyOk);
    s.total = n.total;
    s.passed = n.passed;
    for (const d1l::CheckResult& c : checks) {
        if (!c.ok) s.failed.push_back(d1l::plainCheckLabel(c.id));
        if (c.ok && c.id == "param_sfo") s.dumpTitleId = d1l::titleIdFromParamSfoDetail(c.detail);
    }
    if (!keyOk) s.failed.push_back(d1l::plainCheckLabel(d1l::kKeyCheckId));
    s.state = d1l::allChecksPassed(checks, 0) && keyOk ? d1l_wizard::Summary::State::Complete : d1l_wizard::Summary::State::Needed;
    return s;
}

d1l::FindResult foundTwo() {
    d1l::FindResult f;
    f.candidates.push_back({"<Downloads>\\CUSA00219", "CUSA00219", "01.33", "US", true, false, ""});
    f.candidates.push_back({"<Documents>\\PS4 backups\\CUSA00219", "CUSA00219", "01.33", "US", true, false, ""});
    f.candidates.push_back({"<Desktop>\\CUSA00219-old", "CUSA00219", "01.22", "US", false, false, "Update 01.22 is not supported: this launcher needs update 01.33."});
    f.searched = {"<Downloads>", "<Documents>", "<Desktop>"};
    return f;
}

// --- screens ----------------------------------------------------------------------------------------------------

// The text of tools/launcher/what-works.txt as shipped (a copy for the snapshots: they read no files); the panel's look is reviewed from it.
const char* const kSampleWhatWorks =
    "## Works\n"
    "- A Guardian Rises (Mission 1), then the reveal and on to the Tower, on This PC. On our servers it can still stop on the way: please send a report when it does.\n"
    "- Orbit on This PC: the Director's maps show their missions, and Patrol the Cosmodrome launches from it.\n"
    "- The Tower: Tower North, the plaza and the hangar, on This PC.\n"
    "## Experimental\n"
    "- Orbit on our servers: you sign in and reach Orbit, but the Director shows the planets only, with nothing to launch yet. We are working on it.\n"
    "- Missions & strikes (our servers): story missions, strikes and raids on the project's own scripts. Our lab played many to the end with a helper that does the fights; nobody has yet by hand, and on our servers some stop while loading.\n"
    "## Not yet\n"
    "- Crucible, public events, Prison of Elders.\n"
    "- Activities from The Taken King, The Dark Below and House of Wolves can show \"Requirements Not Met\".\n";

// The terms the terms screens are drawn from: --terms <file> (the shipped tools/launcher/terms.txt), else this short sample.
const char* const kSampleTerms =
    "version sample\n"
    "## Sample terms\n"
    "These are made-up terms for the design review: the snapshot was started without --terms <file>.\n"
    "- A bullet line.\n"
    "- Another bullet line.\n";
d1l::Terms g_terms;

struct Shot {
    std::string name;
    std::function<void(ImVec2 size)> draw;
};

d1ui::HomeModel homeModel(bool tester, const d1l_wizard::Summary& s, const std::string& note = "") {
    d1ui::HomeModel m;
    m.tester = tester;
    m.releaseLabel = tester ? "Tester release 0.1.2" : "Developer checkout";
    m.discordOn = true;
    m.setup = s;
    m.note = note;
    m.clockText = "09:41";
    m.whatWorks = d1l::parseWhatWorks(kSampleWhatWorks);
    return m;
}

std::vector<Shot> screens() {
    std::vector<Shot> list;
    const std::vector<d1l::CheckResult> ok = allPassing(), part = mixed(), none = noGame();
    const auto home = [&list](const std::string& name, int selected, bool tester, d1l_wizard::Summary s, const std::string& note = "") {
        list.push_back({name, [=](ImVec2 size) {
                            d1ui::HomeState st;
                            st.selected = selected;
                            for (int i = 0; i < 5; ++i) st.grow[i] = i == selected ? 1.0f : 0.0f;
                            bool animating = false;
                            d1ui::drawHome(st, homeModel(tester, s, note), size, 0.016f, animating);
                        }});
    };
    home("home-play", 0, true, summaryFor(ok));  // after the first story: Play signs in to Orbit
    list.push_back({"home-play-first", [](ImVec2 size) {  // before it: Play starts A Guardian Rises, then the Tower
                        d1ui::HomeState st;
                        d1ui::HomeModel m = homeModel(true, summaryFor(allPassing()));
                        m.firstTime = true;
                        bool animating = false;
                        d1ui::drawHome(st, m, size, 0.016f, animating);
                    }});
    home("home-setup-needed", 0, true, summaryFor(part));
    home("home-setup-needed-nogame", 0, true, summaryFor(none), "Setup is not finished. The Setup screen shows what to fix");
    home("home-setup-complete", 0, true, summaryFor(ok));
    home("home-setup-unchecked", 0, true, summaryFor({}, false));
    home("home-developer", 0, false, summaryFor({}, false));
    // The tester terms: the screen shown before Play, the same read again from Settings, and Home locked after "Don't accept".
    list.push_back({"terms-gate", [](ImVec2 size) {
                        d1ui::TermsView view;
                        d1ui::drawTerms(g_terms, view, true, size);
                    }});
    list.push_back({"terms-gate-end", [](ImVec2 size) {  // scrolled to the end
                        d1ui::TermsView view;
                        view.scroll = 100000.0f;
                        d1ui::drawTerms(g_terms, view, true, size);
                    }});
    list.push_back({"terms-read", [](ImVec2 size) {
                        d1ui::TermsView view;
                        d1ui::drawTerms(g_terms, view, false, size);
                    }});
    list.push_back({"home-terms-locked", [](ImVec2 size) {
                        d1ui::HomeState st;
                        d1ui::HomeModel m = homeModel(true, summaryFor(allPassing()));
                        m.firstRun = d1ui::FirstRun::Terms;
                        bool animating = false;
                        d1ui::drawHome(st, m, size, 0.016f, animating);
                    }});

    const auto setup = [&list](const std::string& name, d1l_wizard::Preview p) {
        list.push_back({name, [p](ImVec2 size) {
                            d1l_wizard::preview(p);
                            d1l_wizard::draw(size);
                        }});
    };
    d1l_wizard::Preview p;
    p.game = "<Downloads>\\CUSA00219";
    p.data = "<LocalAppData>\\D1Reimagined";
    p.checks = part;
    p.status = "Some checks failed. Follow the fix under each, then press Check again.";
    setup("setup-mixed", p);
    p.checks = ok;
    p.status = "Everything is ready. Close this screen and press Play.";
    setup("setup-allpass", p);
    p.checks = part;
    p.busy = true;
    p.job = 1;
    p.guided = true;
    p.status = "Preparing the game data: this can take a while. Keep this window open\xE2\x80\xA6";
    setup("setup-running-prepare", p);
    p.checks = mixed();
    p.checks[5] = chk("manifest", true, "<Data>\\manifest.bin, pin ok (123456 bytes)");
    p.checks[6] = chk("eboot_elf", true, "<Data>\\eboot.elf, pin ok (12345678 bytes)");
    p.job = 2;
    p.status = "Waiting for the administrator network setup to finish\xE2\x80\xA6";
    setup("setup-running-network", p);
    p.checks = mixed();
    p.openDetails = {"manifest", "network"};
    p.busy = false;
    p.job = -1;
    p.guided = false;
    p.status = "Some checks failed. Follow the fix under each, then press Check again.";
    setup("setup-details-open", p);
    p.openDetails.clear();
    p.checks = ok;
    p.celebrate = true;
    p.status = "Everything is ready. Taking you to Play\xE2\x80\xA6";
    setup("setup-done", p);
    p.celebrate = false;
    p.checks = ok;
    p.checks.insert(p.checks.begin() + 5, chk("sku_config", false, "<Downloads>\\CUSA00219\\sku_config.txt has 2 line-feed byte(s), each after a carriage return",
                                              "sku_config.txt looks changed by a text-mode copy (FTP programs do this to .txt files). If the game closes right after it starts, copy sku_config.txt again with the transfer type set to Binary."));
    p.status = "You can play, but sku_config.txt looks damaged. Read the note next to it, or press Go to Play.";
    setup("setup-sku-warning", p);
    home("home-setup-complete-warning", 0, true, summaryFor(p.checks));
    p = {};
    p.game = "";
    p.data = "<LocalAppData>\\D1Reimagined";
    p.dumpUsable = false;
    p.checks = none;
    p.status = "Choose your game dump folder, then press Check again.";
    setup("setup-nogame", p);
    p.found = foundTwo();
    p.showFound = true;
    p.status = "More than one supported dump was found. Pick the one to use from the list on the right.";
    setup("setup-found", p);
    p = {};
    p.game = "<Downloads>\\CUSA00219";
    p.data = "<LocalAppData>\\D1Reimagined";
    p.pwshMissing = true;
    p.checks = {chk("pwsh", false, "PowerShell 7 (pwsh.exe) was not found.", "Install PowerShell 7 with the command below, then press Check again.")};
    p.status = "PowerShell 7 is needed first.";
    setup("setup-pwsh-missing", p);
    p = {};
    p.game = "";
    p.data = "<LocalAppData>\\D1Reimagined";
    p.dumpUsable = false;
    p.busy = true;
    p.job = 0;
    p.guided = true;
    p.status = "Looking for your game dump on this PC (up to about 20 seconds)\xE2\x80\xA6";
    setup("setup-running-find", p);
    p.busy = false;
    p.job = -1;
    p.guided = false;
    p.needStep = 0;
    p.found = foundTwo();
    p.showFound = true;
    p.message = "More than one supported dump was found.";
    p.status = "Destiny could not find your game by itself. Press Browse and choose your dump folder, or pick one from the list.";
    setup("setup-needs-you", p);

    p.found = {};
    p.showFound = false;
    p.checks = mixed();
    p.needStep = 2;
    p.message = "The network setup did not finish: Windows permission was declined.";
    p.status = "Setup stopped because a step did not finish. Read the message above, then press Set up everything to try again.";
    setup("setup-stopped", p);

    // The hosted servers: made-up key and details only.
    home("home-hosted-nokey", 0, true, hostedSummary(hostedList(), false));
    home("home-hosted-ready", 0, true, hostedSummary(hostedList(), true));
    list.push_back({"activity-picker", [](ImVec2 size) {
                        const std::vector<d1l::Activity> sample = d1l::parseActivities(
                            "index\tkind\tname\tidentifier\tunlock\tlab\n"
                            "168\tstory\tSample mission\tsample_story\t-\twhole-assisted\n"
                            "170\tstory\tSample mission two\tsample_story_2\t-\twhole-assisted\n"
                            "79\tstrike\tSample strike\tsample_strike\t-\twhole-assisted\n"
                            "12\traid\tSample raid\tsample_raid\t128\twhole-assisted\n");
                        d1ui::PickerState st;
                        st.selected = 170;
                        d1ui::drawActivityPicker(st, sample, size);
                    }});
    {
        d1l_wizard::Preview h;
        h.hosted = true;
        h.game = "<Downloads>\\CUSA00219";
        h.data = "<LocalAppData>\\D1Reimagined";
        h.checks = hostedList();
        h.keyState = 0;
        h.needStep = 4;
        h.status = "Your game is ready. Now paste your tester key in the box.";
        setup("setup-hosted-nokey", h);
        h.keyState = 1;
        h.needStep = -1;
        h.keyMasked = d1l::maskKey("d1t_ABCDEFGHJKMNPQRSTVWXYZ0123456789");
        h.status = "Your key is saved.";
        setup("setup-hosted-keysaved", h);
        h.keyState = 0;
        h.keyMasked.clear();
        h.status = d1l::keyProblemText(d1l::KeyProblem::TooShort);
        setup("setup-hosted-badkey", h);
        h.checks = {};
        h.dumpUsable = false;
        h.game = "";
        h.status = "Choose your game dump folder, then press Check again.";
        setup("setup-hosted-nogame", h);
    }
    // The Guardian name dialog of the hosted servers, over the home screen as in the real window (sample names only).
    const auto guardian = [&list](const std::string& name, d1l_account::Mode mode, const std::string& box, const std::string& error, bool busy, int start) {
        list.push_back({name, [=](ImVec2 size) {
                            bool animating = false;
                            d1ui::HomeState st;
                            for (int i = 0; i < 4; ++i) st.grow[i] = i == 0 ? 1.0f : 0.0f;
                            ImGui::BeginDisabled();
                            d1ui::drawHome(st, homeModel(true, hostedSummary(hostedList(), true)), size, 0.016f, animating);
                            ImGui::EndDisabled();
                            d1l_account::preview(mode, box, error, busy, start);
                            d1l_account::draw(size);
                            d1l_account::close();
                        }});
    };
    guardian("account-create", d1l_account::Mode::Create, "", "", false, 0);
    guardian("account-create-geared", d1l_account::Mode::Create, "SampleGuardian", "", false, 1);
    guardian("account-create-badname", d1l_account::Mode::Create, "ab", "", false, 0);
    guardian("account-create-taken", d1l_account::Mode::Create, "SampleGuardian", "That name is taken.", false, 0);
    guardian("account-create-busy", d1l_account::Mode::Create, "SampleGuardian", "", true, 0);
    guardian("account-rename", d1l_account::Mode::Rename, "SampleGuardian", "", false, 0);
    list.push_back({"modal-key-refused", [](ImVec2 size) {  // a refused key: the server's own words, the main button opens the key box
                        bool animating = false;
                        d1ui::HomeState st;
                        for (int i = 0; i < 4; ++i) st.grow[i] = i == 0 ? 1.0f : 0.0f;
                        ImGui::BeginDisabled();
                        d1ui::drawHome(st, homeModel(true, hostedSummary(hostedList(), true)), size, 0.016f, animating);
                        ImGui::EndDisabled();
                        d1l::RelayAnswer a;
                        a.result = d1l::RelayResult::KeyRefused;
                        a.message = "This key is not active. Ask for a new one with /tester-key in the Discord.";
                        const d1l::RelayDialog d = d1l::relayDialog(a);
                        d1ui::modalShow(d.title, d.text, {{"Close", 1, false}, {"Enter key", 2, true}}, d1ui::ModalKind::Problem, false);
                        d1ui::modalDraw(size);
                    }});
    list.push_back({"starting-servers-full", [](ImVec2 size) {
                        d1ui::drawProgress(d1l::retryTitle(d1l::RetryKind::Full), d1l::retryText(d1l::RetryKind::Full, 27), size);
                    }});
    list.push_back({"starting-key-new", [](ImVec2 size) {
                        d1ui::drawProgress(d1l::retryTitle(d1l::RetryKind::KeyNew), d1l::retryText(d1l::RetryKind::KeyNew, 12), size);
                    }});
    list.push_back({"starting", [](ImVec2 size) {
                        d1ui::drawProgress("Starting the local servers\xE2\x80\xA6  12 s", "Orbit, with the Director open", size);
                    }});
    list.push_back({"starting-tester", [](ImVec2 size) {  // tester mode: Save bug report beside Cancel
                        bool save = false;
                        d1ui::drawProgress("Starting the game\xE2\x80\xA6  120 s", "Orbit, with the Director open", size, &save);
                    }});
    list.push_back({"checking", [](ImVec2 size) { d1ui::drawProgress("Checking your files\xE2\x80\xA6", "Orbit, with the Director open", size); }});

    const auto settings = [&list](const std::string& name, int tab, int capturing, bool end = false) {
        list.push_back({name, [=](ImVec2 size) {
                            d1l_settings::preview(tab, capturing, end);
                            d1l_settings::draw(size);
                        }});
    };
    settings("settings-display", 0, -1);
    settings("settings-controls", 1, -1);
    settings("settings-keys", 2, -1);
    settings("settings-keys-capture", 2, 3);
    settings("settings-servers", 3, -1);
    settings("settings-display-end", 0, -1, true);  // the card scrolled to its last row
    settings("settings-controls-end", 1, -1, true);
    settings("settings-servers-end", 3, -1, true);
    list.push_back({"send-report", [](ImVec2 size) { d1_upload::preview(false, 0); d1_upload::draw(size); }});
    list.push_back({"send-report-crash", [](ImVec2 size) { d1_upload::preview(true, 0); d1_upload::draw(size); }});
    list.push_back({"send-report-problem", [](ImVec2 size) { d1_upload::preview(true, 2); d1_upload::draw(size); }});
    list.push_back({"send-report-sent", [](ImVec2 size) { d1_upload::preview(false, 1); d1_upload::draw(size); }});
    list.push_back({"home-no-panel", [](ImVec2 size) {  // what-works.txt missing or unreadable: no panel
                        d1ui::HomeState st;
                        for (int i = 0; i < 5; ++i) st.grow[i] = i == 0 ? 1.0f : 0.0f;
                        d1ui::HomeModel m = homeModel(true, summaryFor(allPassing()));
                        m.whatWorks.clear();
                        bool animating = false;
                        d1ui::drawHome(st, m, size, 0.016f, animating);
                    }});

    // The message dialog, over the home screen as it appears in the real window.
    const auto modal = [&list, ok](const std::string& name, const std::string& title, const std::string& body, d1ui::ModalKind kind, bool copy) {
        list.push_back({name, [=](ImVec2 size) {
                            bool animating = false;
                            d1ui::HomeState st;
                            for (int i = 0; i < 4; ++i) st.grow[i] = i == 0 ? 1.0f : 0.0f;
                            ImGui::BeginDisabled();
                            d1ui::drawHome(st, homeModel(true, summaryFor(ok)), size, 0.016f, animating);
                            ImGui::EndDisabled();
                            d1ui::modalShow(title, body, {{"OK", 1, true}}, kind, copy);
                            d1ui::modalDraw(size);
                        }});
    };
    modal("modal-problem", "Destiny could not start",
          "The game could not start because the local network is not set up.\n\nRun Setup, then press Set up network. Windows asks for your permission once.\n\n"
          "boot-refused.txt: Refusing to start: the lab adapter KM-TEST Loopback Adapter was not found.",
          d1ui::ModalKind::Problem, true);
    modal("modal-info", "Your bug report is on the Desktop",
          "<Desktop>\\D1Reimagined-report-20261206-094100.zip\n\nIt holds the setup check results and the logs of the last run (errors first), with your home folder replaced by "
          "%USERPROFILE%. It never holds game files, screenshots, the manifest or ELF, config.json or paths.json. Look through it, then attach it to your report.",
          d1ui::ModalKind::Info, false);
    return list;
}

// --- PNG ------------------------------------------------------------------------------------------------------

bool writePng(const std::wstring& file, const std::vector<unsigned char>& rgba, UINT w, UINT h) {
    IWICImagingFactory* factory = nullptr;
    if (FAILED(CoCreateInstance(CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&factory)))) return false;
    IWICStream* stream = nullptr;
    IWICBitmapEncoder* encoder = nullptr;
    IWICBitmapFrameEncode* frame = nullptr;
    IPropertyBag2* props = nullptr;
    bool ok = false;
    WICPixelFormatGUID format = GUID_WICPixelFormat32bppBGRA;  // what the PNG encoder takes: the red and blue bytes are swapped below
    std::vector<unsigned char> bgra = rgba;
    for (size_t i = 0; i + 3 < bgra.size(); i += 4) std::swap(bgra[i], bgra[i + 2]);
    do {
        if (FAILED(factory->CreateStream(&stream)) || FAILED(stream->InitializeFromFilename(file.c_str(), GENERIC_WRITE))) break;
        if (FAILED(factory->CreateEncoder(GUID_ContainerFormatPng, nullptr, &encoder)) || FAILED(encoder->Initialize(stream, WICBitmapEncoderNoCache))) break;
        if (FAILED(encoder->CreateNewFrame(&frame, &props)) || FAILED(frame->Initialize(props))) break;
        if (FAILED(frame->SetSize(w, h)) || FAILED(frame->SetPixelFormat(&format)) || format != GUID_WICPixelFormat32bppBGRA) break;
        if (FAILED(frame->WritePixels(h, w * 4, static_cast<UINT>(bgra.size()), bgra.data()))) break;
        if (FAILED(frame->Commit()) || FAILED(encoder->Commit())) break;
        ok = true;
    } while (false);
    if (props) props->Release();
    if (frame) frame->Release();
    if (encoder) encoder->Release();
    if (stream) stream->Release();
    factory->Release();
    return ok;
}

LRESULT CALLBACK plainProc(HWND w, UINT msg, WPARAM wp, LPARAM lp) { return DefWindowProcW(w, msg, wp, lp); }

std::wstring scaleTag(float scale) {
    if (scale == 1.0f) return L"";
    wchar_t buf[24];
    swprintf(buf, std::size(buf), L"@%gx", static_cast<double>(scale));
    return buf;
}

// One frame of one screen in the full-window ImGui window, as the real window draws it.
bool frameOf(const Shot& shot, ImVec2 size, std::vector<unsigned char>& rgba, UINT& w, UINT& h) {
    d1ui::beginLayout(size);
    ImGuiIO& io = ImGui::GetIO();
    io.ConfigFlags = ImGuiConfigFlags_None;
    if (!d1ui::gfxBegin()) return false;
    io.AddMousePosEvent(-FLT_MAX, -FLT_MAX);  // no hover from the real pointer
    ImGui::SetNextWindowPos(ImVec2(0, 0));
    ImGui::SetNextWindowSize(size);
    constexpr ImGuiWindowFlags kRoot = ImGuiWindowFlags_NoDecoration | ImGuiWindowFlags_NoBackground | ImGuiWindowFlags_NoSavedSettings |
                                       ImGuiWindowFlags_NoBringToFrontOnFocus | ImGuiWindowFlags_NoMove | ImGuiWindowFlags_NoScrollWithMouse;
    ImGui::PushStyleVar(ImGuiStyleVar_WindowPadding, ImVec2(0, 0));
    ImGui::Begin("##root", nullptr, kRoot);
    d1ui::drawBackground(ImGui::GetWindowDrawList(), size);
    shot.draw(size);
    ImGui::End();
    ImGui::PopStyleVar();
    return d1ui::gfxEndCapture(rgba, w, h);
}

}  // namespace

bool parseSizes(const std::wstring& text, std::vector<Options::Size>& out) {
    out.clear();
    size_t pos = 0;
    while (pos <= text.size()) {
        size_t end = text.find(L',', pos);
        if (end == std::wstring::npos) end = text.size();
        const std::wstring one = text.substr(pos, end - pos);
        wchar_t* afterW = nullptr;
        wchar_t* afterH = nullptr;
        const long w = wcstol(one.c_str(), &afterW, 10);
        if (!afterW || (*afterW != L'x' && *afterW != L'X')) return false;
        const long h = wcstol(afterW + 1, &afterH, 10);
        if (!afterH || *afterH != L'\0' || w < 320 || h < 200 || w > 7680 || h > 4320) return false;
        out.push_back({static_cast<int>(w), static_cast<int>(h)});
        pos = end + 1;
    }
    return !out.empty();
}

int run(HINSTANCE instance, const Options& options, std::string& log) {
    if (options.outDir.empty()) return 2;
    d1lw::makeDirs(options.outDir);
    g_terms = d1l::parseTerms(options.termsFile.empty() ? std::string(kSampleTerms) : d1lw::readFile(options.termsFile));
    CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
    WNDCLASSW wc{};
    wc.lpfnWndProc = plainProc;
    wc.hInstance = instance;
    wc.lpszClassName = L"D1ReimaginedDestinySnapshot";
    RegisterClassW(&wc);
    std::vector<Options::Size> sizes = options.sizes;
    if (sizes.empty()) sizes.push_back({});
    int failures = 0, written = 0;
    for (const Options::Size& sz : sizes) {
        const int pw = static_cast<int>(sz.w * options.scale + 0.5f), ph = static_cast<int>(sz.h * options.scale + 0.5f);
        // A hidden pop-up window of exactly the client size: it is never shown, and nothing is presented.
        HWND window = CreateWindowExW(WS_EX_TOOLWINDOW, wc.lpszClassName, L"Destiny snapshot", WS_POPUP, 0, 0, pw, ph, nullptr, nullptr, instance, nullptr);
        if (!window) return 3;
        if (d1ui::gfxInit(window) != d1ui::GfxInit::Ok) {
            d1ui::gfxShutdown();
            DestroyWindow(window);
            return 4;
        }
        d1ui::gfxResize(static_cast<UINT>(pw), static_cast<UINT>(ph));
        for (const Shot& shot : screens()) {
            std::vector<unsigned char> rgba;
            UINT w = 0, h = 0;
            bool ok = true;
            for (int i = 0; i < 4 && ok; ++i) ok = frameOf(shot, ImVec2(static_cast<float>(pw), static_cast<float>(ph)), rgba, w, h);
            const std::wstring file = options.outDir + L"\\" + widen(shot.name) + L"_" + std::to_wstring(sz.w) + L"x" + std::to_wstring(sz.h) +
                                      scaleTag(options.scale) + L".png";
            if (ok && writePng(file, rgba, w, h)) {
                ++written;
            } else {
                ++failures;
                log += "failed: " + d1lw::narrow(file) + "\n";
            }
        }
        d1ui::gfxShutdown();
        DestroyWindow(window);
    }
    log += std::to_string(written) + " snapshot(s) written to " + d1lw::narrow(options.outDir) + "\n";
    return failures == 0 ? 0 : 1;
}

}  // namespace d1snap
