# SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
# SPDX-License-Identifier: GPL-2.0-or-later
#
# Destiny.exe, the one-click launcher (tools/launcher/README.md). Adapted from the Platinum Banner
# launcher's CMake files (xpbeats00-sudo). Build: tools/launcher/build.ps1
cmake_minimum_required(VERSION 3.24)
project(D1ReimaginedLauncher VERSION 0.1.0 DESCRIPTION "One-click launcher for D1 Reimagined" LANGUAGES CXX)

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
add_library(d1l_core STATIC src/json.cpp src/session.cpp src/bindings.cpp src/file_guard.cpp src/setup.cpp)
target_include_directories(d1l_core PUBLIC include)
target_link_libraries(d1l_core PRIVATE d1l_options)

# Destiny.exe: the one program to double-click.
add_executable(destiny_launcher WIN32 src/destiny_main.cpp src/destiny_settings.cpp src/setup_wizard.cpp)
set_target_properties(destiny_launcher PROPERTIES OUTPUT_NAME Destiny)
target_link_libraries(destiny_launcher PRIVATE d1l_core d1l_options user32 gdi32 shell32 advapi32 ole32)

if(D1L_BUILD_TESTS)
    enable_testing()
    add_executable(launcher_tests tests/launcher_tests.cpp)
    target_link_libraries(launcher_tests PRIVATE d1l_core d1l_options)
    add_test(NAME launcher_tests COMMAND launcher_tests)
    add_executable(guard_tests tests/guard_tests.cpp)
    target_link_libraries(guard_tests PRIVATE d1l_core d1l_options)
    add_test(NAME guard_tests COMMAND guard_tests)
    add_executable(setup_tests tests/setup_tests.cpp)
    target_link_libraries(setup_tests PRIVATE d1l_core d1l_options)
    add_test(NAME setup_tests COMMAND setup_tests)
endif()
