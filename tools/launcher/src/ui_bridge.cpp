// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Implementation of the typed JSON bridge codec (see d1l/ui_bridge.h).
#include "d1l/ui_bridge.h"

#include <cstdio>

#include "d1l/json.h"

namespace d1l {
namespace {

const char* phaseName(BridgePhase p) {
    switch (p) {
    case BridgePhase::Checking: return "checking";
    case BridgePhase::Updating: return "updating";
    case BridgePhase::Failed: return "failed";
    case BridgePhase::Restarting: return "restarting";
    case BridgePhase::Done: return "done";
    }
    return "checking";
}

const char* stepName(BridgeStep s) {
    switch (s) {
    case BridgeStep::Download: return "download";
    case BridgeStep::Verify: return "verify";
    case BridgeStep::Unpack: return "unpack";
    case BridgeStep::Install: return "install";
    case BridgeStep::Restart: return "restart";
    }
    return "download";
}

bool containsCaseInsensitive(std::string_view haystack, std::string_view needle) {
    if (needle.empty() || haystack.size() < needle.size()) return false;
    for (std::size_t i = 0; i + needle.size() <= haystack.size(); ++i) {
        bool match = true;
        for (std::size_t j = 0; j < needle.size(); ++j) {
            char a = haystack[i + j];
            char b = needle[j];
            if (a >= 'A' && a <= 'Z') a = static_cast<char>(a - 'A' + 'a');
            if (b >= 'A' && b <= 'Z') b = static_cast<char>(b - 'A' + 'a');
            if (a != b) { match = false; break; }
        }
        if (match) return true;
    }
    return false;
}

std::string updateTitle(const UpdateSnapshot& st) {
    switch (st.phase) {
    case BridgePhase::Failed:
        return st.target.empty() ? "Update could not finish" : "Could not update to " + st.target;
    case BridgePhase::Restarting:
        return st.target.empty() ? "Restarting..." : "Updating to " + st.target + "...";
    case BridgePhase::Updating:
        return st.target.empty() ? "Updating..." : "Updating to " + st.target + "...";
    case BridgePhase::Done:
        return "Up to date";
    case BridgePhase::Checking:
        return "Checking for updates...";
    }
    return "Checking for updates...";
}

std::string updateDetail(const UpdateSnapshot& st) {
    switch (st.phase) {
    case BridgePhase::Failed:
        return st.failure.empty() ? "The update could not finish. Try again or close Destiny." : st.failure;
    case BridgePhase::Restarting:
        return "Starting the new Destiny launcher...";
    case BridgePhase::Updating:
        switch (st.step) {
        case BridgeStep::Download:
            if (st.total > 0) {
                return "Downloading the update (" + formatBridgeBytes(st.done) + " of " + formatBridgeBytes(st.total) + ")...";
            }
            return "Downloading the update...";
        case BridgeStep::Verify: return "Checking the downloaded update (SHA-256)...";
        case BridgeStep::Unpack: return "Unpacking the update...";
        case BridgeStep::Install: return "Installing the new files...";
        case BridgeStep::Restart: return "Starting the new Destiny launcher...";
        }
        return "Updating...";
    case BridgePhase::Done:
        return "Launching Destiny...";
    case BridgePhase::Checking:
        return "Seeing if a newer release is available.";
    }
    return "Seeing if a newer release is available.";
}

}  // namespace

std::string formatBridgeBytes(std::uint64_t bytes) {
    char buf[48];
    const double d = static_cast<double>(bytes);
    if (bytes < 1024ULL) {
        std::snprintf(buf, sizeof(buf), "%llu B", static_cast<unsigned long long>(bytes));
    } else if (bytes < 1024ULL * 1024ULL) {
        std::snprintf(buf, sizeof(buf), "%.0f KB", d / 1024.0);
    } else if (bytes < 1024ULL * 1024ULL * 1024ULL) {
        std::snprintf(buf, sizeof(buf), "%.1f MB", d / (1024.0 * 1024.0));
    } else {
        std::snprintf(buf, sizeof(buf), "%.2f GB", d / (1024.0 * 1024.0 * 1024.0));
    }
    return buf;
}

bool bridgeTextRedacted(std::string_view text) {
    if (containsCaseInsensitive(text, "wss://")) return false;
    if (containsCaseInsensitive(text, "d1t_")) return false;
    return true;
}

std::string sanitizeBridgeText(std::string_view raw) {
    std::string cleaned = cleanServerMessage(raw);
    if (!bridgeTextRedacted(cleaned)) {
        return "[redacted]";
    }
    return cleaned;
}

UpdateSnapshot snapshotFromUpdate(BridgePhase phase, BridgeStep step, std::uint64_t done, std::uint64_t total,
                                  std::string_view target, std::string_view failure) {
    UpdateSnapshot s;
    s.phase = phase;
    s.step = step;
    s.done = done;
    s.total = total;
    s.target = sanitizeBridgeText(target);
    s.failure = sanitizeBridgeText(failure);
    return s;
}

std::string encodeInitMessage(const InitSnapshot& init) {
    Json payload = Json::object();
    payload["version"] = Json::string(sanitizeBridgeText(init.version));
    payload["releaseLabel"] = Json::string(sanitizeBridgeText(init.releaseLabel));
    payload["testerMode"] = Json::boolean(init.testerMode);
    payload["serversMode"] = Json::string(serversKnobValue(init.serversMode));

    Json msg = Json::object();
    msg["type"] = Json::string("init");
    msg["payload"] = std::move(payload);
    return msg.dump(0);
}

std::string encodeUpdateStateMessage(const UpdateSnapshot& st) {
    UpdateSnapshot safe = st;
    safe.target = sanitizeBridgeText(st.target);
    safe.failure = sanitizeBridgeText(st.failure);

    long long progressPct = -1;
    if (safe.phase == BridgePhase::Updating && safe.step == BridgeStep::Download && safe.total > 0) {
        const std::uint64_t clamped = safe.done > safe.total ? safe.total : safe.done;
        progressPct = static_cast<long long>((clamped * 100ULL) / safe.total);
    } else if (safe.phase == BridgePhase::Restarting || safe.phase == BridgePhase::Done) {
        progressPct = 100;
    }

    Json payload = Json::object();
    payload["phase"] = Json::string(phaseName(safe.phase));
    payload["step"] = Json::string(stepName(safe.step));
    payload["done"] = Json::number(static_cast<long long>(safe.done));
    payload["total"] = Json::number(static_cast<long long>(safe.total));
    payload["progressPct"] = Json::number(progressPct);
    payload["target"] = Json::string(safe.target);
    payload["failure"] = Json::string(safe.failure);
    payload["title"] = Json::string(updateTitle(safe));
    payload["detail"] = Json::string(updateDetail(safe));

    Json msg = Json::object();
    msg["type"] = Json::string("state/update");
    msg["payload"] = std::move(payload);
    return msg.dump(0);
}

BridgeAction parseClientAction(std::string_view jsonText) {
    BridgeAction act;
    Json doc;
    std::string err;
    if (!Json::parse(jsonText, doc, err) || !doc.isObject()) {
        act.error = err.empty() ? "action must be a JSON object" : err;
        return act;
    }
    const Json* typeVal = doc.find("type");
    if (!typeVal || !typeVal->isString()) {
        act.error = "missing string field: type";
        return act;
    }
    const std::string& kind = typeVal->asString();
    if (kind == "ui/ready") {
        act.type = ActionType::UiReady;
        return act;
    }
    if (kind == "update/retry") {
        act.type = ActionType::UpdateRetry;
        return act;
    }
    if (kind == "window/close") {
        act.type = ActionType::WindowClose;
        return act;
    }
    if (kind == "open/external") {
        const Json* payload = doc.find("payload");
        const Json* target = payload ? payload->find("target") : nullptr;
        if (!target || !target->isString()) {
            act.error = "open/external requires payload.target";
            return act;
        }
        const std::string& t = target->asString();
        if (t != "discord" && t != "logs-folder" && t != "data-folder") {
            act.error = "unknown external target";
            return act;
        }
        act.type = ActionType::OpenExternal;
        act.target = t;
        return act;
    }
    act.error = "unknown action type: " + kind;
    return act;
}

}  // namespace d1l
