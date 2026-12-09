// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for the typed WebView2 JSON bridge (d1l/ui_bridge.h).
#include <cstdio>
#include <string>

#include "d1l/json.h"
#include "d1l/ui_bridge.h"

namespace {
int failures = 0;
void expect(bool ok, const char* what, int line) {
    if (!ok) {
        std::fprintf(stderr, "FAIL line %d: %s\n", line, what);
        ++failures;
    }
}
#define EXPECT(cond) expect((cond), #cond, __LINE__)
bool has(const std::string& s, const std::string& part) { return s.find(part) != std::string::npos; }
}  // namespace

int main() {
    using namespace d1l;

    // 1. encodeInitMessage round-trips cleanly and selects serversMode.
    {
        InitSnapshot init{"0.1.10", "Tester release 0.1.10", true, Servers::Hosted};
        const std::string raw = encodeInitMessage(init);
        Json parsed;
        std::string err;
        EXPECT(Json::parse(raw, parsed, err));
        EXPECT(parsed.find("type")->asString() == "init");
        const Json* p = parsed.find("payload");
        EXPECT(p && p->find("version")->asString() == "0.1.10");
        EXPECT(p->find("releaseLabel")->asString() == "Tester release 0.1.10");
        EXPECT(p->find("testerMode")->asBool() == true);
        EXPECT(p->find("serversMode")->asString() == "hosted");
    }

    // 2. encodeUpdateStateMessage computes percentages, titles, and details.
    {
        const UpdateSnapshot snap = snapshotFromUpdate(BridgePhase::Updating, BridgeStep::Download, 5242880, 10485760, "0.1.10", "");
        const std::string raw = encodeUpdateStateMessage(snap);
        Json parsed;
        std::string err;
        EXPECT(Json::parse(raw, parsed, err));
        EXPECT(parsed.find("type")->asString() == "state/update");
        const Json* p = parsed.find("payload");
        EXPECT(p && p->find("phase")->asString() == "updating");
        EXPECT(p->find("step")->asString() == "download");
        EXPECT(p->find("progressPct")->asInt() == 50);
        EXPECT(p->find("title")->asString() == "Updating to 0.1.10...");
        EXPECT(has(p->find("detail")->asString(), "5.0 MB of 10.0 MB"));
    }

    // 3. Secret boundary: wss:// relay URLs and d1t_ keys never survive outgoing encoding.
    {
        const UpdateSnapshot leaky = snapshotFromUpdate(
            BridgePhase::Failed, BridgeStep::Download, 0, 0, "0.1.10",
            "relay failed at wss://secret.example.test/ws with d1t_0123456789ABCDEFGHJKMNPQRSTVWXYZ");
        const std::string raw = encodeUpdateStateMessage(leaky);
        EXPECT(bridgeTextRedacted(raw));
        EXPECT(!has(raw, "wss://"));
        EXPECT(!has(raw, "d1t_"));
        EXPECT(has(raw, "[redacted]"));

        const UpdateSnapshot leakyUrl = snapshotFromUpdate(BridgePhase::Failed, BridgeStep::Download, 0, 0, "wss://x.y", "plain error");
        const std::string raw2 = encodeUpdateStateMessage(leakyUrl);
        EXPECT(bridgeTextRedacted(raw2));
        EXPECT(!has(raw2, "wss://"));
    }

    // 4. ClientAction parsing & rejection of invalid/unknown payloads.
    {
        auto a = parseClientAction(R"({"type":"ui/ready"})");
        EXPECT(a.type == ActionType::UiReady && a.error.empty());

        a = parseClientAction(R"({"type":"update/retry"})");
        EXPECT(a.type == ActionType::UpdateRetry);

        a = parseClientAction(R"({"type":"window/close"})");
        EXPECT(a.type == ActionType::WindowClose);

        a = parseClientAction(R"({"type":"open/external","payload":{"target":"discord"}})");
        EXPECT(a.type == ActionType::OpenExternal && a.target == "discord");

        EXPECT(parseClientAction(R"({"type":"open/external","payload":{"target":"calc.exe"}})").type == ActionType::Invalid);
        EXPECT(parseClientAction(R"({"type":"unknown/op"})").type == ActionType::Invalid);
        EXPECT(parseClientAction("not json").type == ActionType::Invalid);
        EXPECT(parseClientAction("[]").type == ActionType::Invalid);
    }

    if (failures) return 1;
    std::printf("bridge_tests: all checks passed\n");
    return 0;
}
