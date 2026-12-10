// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the console-style home screen (tiles, hero, footer) and the start-progress screen. Drawing and input
// only: what a click does is decided by destiny_main.cpp from the HomeAct returned here.
#pragma once

#include <string>
#include <vector>

#include "d1l/session.h"
#include "imgui.h"
#include "d1l/first_playthrough.h"
#include "d1l/what_works.h"
#include "setup_wizard.h"

namespace d1ui {

// The first-run steps in their order: Setup (game data; the setup check and its next-step button), then Terms (the tester terms are not accepted: Play is
// locked; destiny_main.cpp shows the terms screen, or after "Don't accept" this Home with the lock line), then the account name, then Play. None: every step is done.
enum class FirstRun { None, Terms, Name };

struct HomeModel {
    bool tester = false;            // tester release: the Setup tile and pill show
    bool hosted = false;            // the session will run on our servers (Missions & strikes is playable only then)
    std::string releaseLabel;       // "Tester release 0.1.0" or "Developer checkout"
    bool discordOn = true;          // launcher.env D1_DISCORD is not "0"
    d1l_wizard::Summary setup;      // the last setup check
    std::string note;               // a line above the footer (a setup problem, a stale-file recovery)
    std::string clockText;          // snapshot mode: a fixed clock ("" = the PC clock)
    std::vector<d1l::WorkSection> whatWorks;  // tools/launcher/what-works.txt, parsed; empty: no panel
    bool firstTime = false;         // the first story is not done yet: Play starts A Guardian Rises, then the Tower (else Orbit); d1l/first_playthrough.h
    FirstRun firstRun = FirstRun::None;  // the step before Play that is still open (after Setup): Name shows "Choose your name" instead of Play
};

struct HomeState {
    int selected = 0;               // index into the visible tiles (0: the Play card)
    float grow[5] = {1, 0, 0, 0, 0};   // 0..1 per tile: how selected it is (animated)
    int focus = 0;                  // the keyboard's place: 0 tiles (the selected one), 1 Options, 2 status pill, 3 settings
    float whatScroll = 0.0f;        // the What works now panel, scrolled when it is longer than its card
    bool focusVisible = false;
};

enum class HomeKind { None, Play, OpenSetup, OpenSettings, BugReport, SendReport, PickActivity, KnownIssues, ReadTerms };  // the Options button is OpenSettings; PickActivity opens the Missions & strikes list; KnownIssues opens the known-issues page; ReadTerms (Play locked) shows the terms again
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
