# SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
# SPDX-License-Identifier: GPL-2.0-or-later
#
# Destiny.exe, the one-click launcher (tools/launcher/README.md). Adapted from the Platinum Banner
# launcher's CMake files (xpbeats00-sudo). Build: tools/launcher/build.ps1
cmake_minimum_required(VERSION 3.24)
project(D1ReimaginedLauncher VERSION 0.1.0 DESCRIPTION "One-click launcher for D1 Reimagined" LANGUAGES CXX RC)

if(NOT WIN32)
    message(FATAL_ERROR "Destiny.exe is a Windows program.")
endif()

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_RUNTIME_OUTPUT_DIRECTORY ${CMAKE_BINARY_DIR}/bin)

option(D1L_BUILD_TESTS "Build the launcher's unit tests" ON)

add_library(d1l_options INTERFACE)
target_compile_definitions(d1l_options INTERFACE NOMINMAX WIN32_LEAN_AND_MEAN UNICODE _UNICODE)
if(MSVC)
    target_compile_options(d1l_options INTERFACE /W4 /permissive- /utf-8 /EHsc)
endif()

# Portable core (unit tested): JSON, settings knobs, session commands, key bindings, first-run setup.
add_library(d1l_core STATIC src/json.cpp src/session.cpp src/session_track.cpp src/bindings.cpp src/file_guard.cpp src/setup.cpp src/report.cpp src/upload.cpp src/hosted.cpp src/diag.cpp src/tester_id.cpp src/update.cpp src/account.cpp)
target_include_directories(d1l_core PUBLIC include)
target_link_libraries(d1l_core PRIVATE d1l_options)

# Dear ImGui (MIT, third_party/imgui) with its Win32 + Direct3D 11 backends: the window's presentation. Built without
# the project's warning flags (it is not our code).
add_library(imgui STATIC
    third_party/imgui/imgui.cpp third_party/imgui/imgui_draw.cpp third_party/imgui/imgui_tables.cpp third_party/imgui/imgui_widgets.cpp
    third_party/imgui/backends/imgui_impl_win32.cpp third_party/imgui/backends/imgui_impl_dx11.cpp)
target_include_directories(imgui PUBLIC third_party/imgui)
target_compile_definitions(imgui PUBLIC NOMINMAX IMGUI_DISABLE_DEMO_WINDOWS IMGUI_DISABLE_DEBUG_TOOLS)
if(MSVC)
    target_compile_options(imgui PRIVATE /W3 /utf-8)
endif()
target_link_libraries(imgui PUBLIC d3d11 dxgi d3dcompiler dwmapi)

# The version the launcher reports (its user-agent, bug reports, the log): the release's, e.g. -DD1L_RELEASE_VERSION=0.1.8
# (build.ps1 -Version). Empty = the project version above, which is only a placeholder between releases.
set(D1L_RELEASE_VERSION "" CACHE STRING "Release version stamped into the launcher (empty: PROJECT_VERSION)")
if(D1L_RELEASE_VERSION)
    set(D1L_VERSION_STRING "${D1L_RELEASE_VERSION}")
else()
    set(D1L_VERSION_STRING "${PROJECT_VERSION}")
endif()

# Destiny.exe: the one program to double-click. The fonts (Inter, Space Grotesk; SIL OFL 1.1) are embedded by destiny.rc.
add_executable(destiny_launcher WIN32 src/destiny_main.cpp src/destiny_settings.cpp src/setup_wizard.cpp src/home_ui.cpp src/bug_report.cpp src/report_upload.cpp src/hosted_win.cpp src/account_ui.cpp src/diag_win.cpp src/event_log.cpp
               src/ui_draw.cpp src/ui_controls.cpp src/ui_gfx.cpp src/snapshot.cpp src/update_win.cpp src/destiny.rc)
set_target_properties(destiny_launcher PROPERTIES OUTPUT_NAME Destiny)
target_link_libraries(destiny_launcher PRIVATE d1l_core d1l_options imgui user32 gdi32 shell32 advapi32 ole32 windowscodecs winhttp bcrypt wevtapi version dxgi)
target_compile_definitions(destiny_launcher PRIVATE D1L_VERSION="${D1L_VERSION_STRING}")

if(D1L_BUILD_TESTS)
    enable_testing()
    add_executable(launcher_tests tests/launcher_tests.cpp)
    target_link_libraries(launcher_tests PRIVATE d1l_core d1l_options)
    add_test(NAME launcher_tests COMMAND launcher_tests)
    add_executable(track_tests tests/track_tests.cpp)
    target_link_libraries(track_tests PRIVATE d1l_core d1l_options)
    add_test(NAME track_tests COMMAND track_tests)
    add_executable(guard_tests tests/guard_tests.cpp)
    target_link_libraries(guard_tests PRIVATE d1l_core d1l_options)
    add_test(NAME guard_tests COMMAND guard_tests)
    add_executable(setup_tests tests/setup_tests.cpp)
    target_link_libraries(setup_tests PRIVATE d1l_core d1l_options)
    add_test(NAME setup_tests COMMAND setup_tests)
    add_executable(report_tests tests/report_tests.cpp)
    target_link_libraries(report_tests PRIVATE d1l_core d1l_options)
    add_test(NAME report_tests COMMAND report_tests)
    add_executable(upload_tests tests/upload_tests.cpp)
    target_link_libraries(upload_tests PRIVATE d1l_core d1l_options)
    add_test(NAME upload_tests COMMAND upload_tests)
    add_executable(hosted_tests tests/hosted_tests.cpp)
    target_link_libraries(hosted_tests PRIVATE d1l_core d1l_options)
    add_test(NAME hosted_tests COMMAND hosted_tests)
    add_executable(account_tests tests/account_tests.cpp)
    target_link_libraries(account_tests PRIVATE d1l_core d1l_options)
    add_test(NAME account_tests COMMAND account_tests)
    add_executable(diag_tests tests/diag_tests.cpp)
    target_link_libraries(diag_tests PRIVATE d1l_core d1l_options)
    add_test(NAME diag_tests COMMAND diag_tests)
    add_executable(update_tests tests/update_tests.cpp src/update_win.cpp)
    target_include_directories(update_tests PRIVATE src)
    target_link_libraries(update_tests PRIVATE d1l_core d1l_options winhttp bcrypt)
    target_compile_definitions(update_tests PRIVATE D1L_VERSION="${D1L_VERSION_STRING}")
    add_test(NAME update_tests COMMAND update_tests)
endif()
