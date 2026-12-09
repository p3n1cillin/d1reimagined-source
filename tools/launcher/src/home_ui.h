// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the console-style home screen (tiles, hero, footer) and the start-progress screen. Drawing and input
// only: what a click does is decided by destiny_main.cpp from the HomeAct returned here.
#pragma once

#include <string>

#include "d1l/session.h"
#include "imgui.h"
#include "setup_wizard.h"

namespace d1ui {

struct HomeModel {
    bool tester = false;            // tester release: the Setup tile and pill show
    bool hosted = false;            // the session will run on our servers: The Tower is playable in a tester release, else "Coming later"
    std::string releaseLabel;       // "Tester release 0.1.0" or "Developer checkout"
    bool discordOn = true;          // launcher.env D1_DISCORD is not "0"
    d1l_wizard::Summary setup;      // the last setup check
    std::string note;               // a line above the footer (a setup problem, a stale-file recovery)
    std::string clockText;          // snapshot mode: a fixed clock ("" = the PC clock)
};

struct HomeState {
    int selected = 0;               // index into the visible tiles
    float grow[5] = {1, 0, 0, 0, 0};   // 0..1 per tile: how selected it is (animated)
    int focus = 0;                  // the keyboard's place: 0 tiles, 1 Play, 2 Options, 3 status pill, 4 settings
    bool focusVisible = false;
};

enum class HomeKind { None, Play, OpenSetup, OpenSettings, BugReport, SendReport, PickActivity };  // the hero's Options button is OpenSettings; PickActivity opens the Missions & strikes list
struct HomeAct {
    HomeKind kind = HomeKind::None;
    d1l::Session session = d1l::Session::Orbit;  // for Play
    d1l::NextStep step = d1l::NextStep::None;    // for OpenSetup: the primary button's step, run at once (None: just open Setup)
};

// Draws the home screen inside the full-window ImGui window and reads the keys (left/right, Tab, Enter). `animating` is set
// when the next frames are needed soon (a tile still growing).
HomeAct drawHome(HomeState& state, const HomeModel& model, ImVec2 size, float dt, bool& animating);

// The screen shown while the files are checked and the game starts: a title, a line of detail and Cancel. True when Cancel was pressed.
// With `saveReport` (tester mode, while a session runs), "Save bug report" sits next to Cancel and sets *saveReport when pressed; it stops nothing.
bool drawProgress(const std::string& title, const std::string& detail, ImVec2 size, bool* saveReport = nullptr);

enum class UpdateAct { None, Retry, Close };
// Mandatory update screen: checking, downloading (progress in [0, 1] draws a bar; < 0 draws a spinner), or failed (Try again + Close).
UpdateAct drawUpdate(const std::string& title, const std::string& detail, float progress, bool failed, bool canClose, ImVec2 size);

}  // namespace d1ui
