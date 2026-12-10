// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// D1 Reimagined launcher - playing on the project's hosted servers (the VPS): which servers a start uses, the tester key (its shape,
// its masking, its file), the answer of GET https://d1reimagined.com/api/tester/relay, the retry rules of the session script's exit
// codes 75 and 76, and the child environment block that carries the relay address. Portable (std only, no Windows calls), unit tested.
// The WinHTTP call, the key file and the dialogs are src/hosted_win.cpp and the screens.
//
// Secrets: the tester key and the relay address are never logged, shown in full after saving, put in a report, on a command line or in
// this process' environment. Nothing in this header formats either into a message.
#pragma once

#include <string>
#include <string_view>
#include <vector>

namespace d1l {

// --- which servers a start uses (shared contract, rule A) --------------------------------------------------------------------
// launcher.env D1_SERVERS ("local" or "hosted") decides when it is set and not empty; otherwise a tester release is hosted and a
// developer checkout is local. An environment variable of the same name is never read. A value that is neither word (after trimming
// blanks, ignoring case) is the same as no value: the script side rejects it, the launcher keeps to the default for the window.
enum class Servers { Local, Hosted };
constexpr const char* kKnobServers = "D1_SERVERS";
Servers serversFor(std::string_view knobValue, bool testerMode);
// Under Wine or Proton (Linux) This PC's servers cannot run: they need Windows. `wine` is the launcher's detection (hosted_win.cpp,
// d1_hosted::underWine(); a test passes it in). "" when This PC can be chosen, else the one line that says why.
constexpr const char* kThisPcNeedsWindows = "This PC needs Windows. On Linux, play on Our servers.";
const char* thisPcBlockedReason(bool wine);
const char* serversKnobValue(Servers s);  // "local" / "hosted"
// Updates or adds D1_SERVERS in `envText` (preserving other launcher.env entries).
std::string setServersKnob(std::string_view envText, Servers mode);

// --- the tester key ---------------------------------------------------------------------------------------------------------
// d1t_ and 32 Crockford base32 characters (0-9 and A-Z without I, L, O, U): 36 characters.
constexpr const char* kKeyPrefix = "d1t_";
constexpr std::size_t kKeyLength = 36;
enum class KeyProblem { None, Empty, WrongStart, TooShort, TooLong, BadCharacter };
struct KeyParse {
    bool ok = false;
    KeyProblem problem = KeyProblem::None;
    std::string key;  // the key as it is stored: prefix d1t_, the rest in capitals; "" unless ok
};
// A pasted text: blanks, quotes (straight, curly and the backtick Discord uses for code) and a byte order mark around it are
// removed, lower case is accepted and raised (the prefix stays d1t_). Nothing is looked up: a key that has the right shape is "ok".
KeyParse parseTesterKey(std::string_view pasted);
// What to tell the tester about a problem; never quotes the pasted text.
std::string keyProblemText(KeyProblem p);
// The key for the screen: every character but the last four hidden (U+2022), the same length as the key. "" for text that is not a key.
std::string maskKey(std::string_view key);
// tester-key.txt: the key and one line end, UTF-8 without a byte order mark. Reading it back: the first line, the same rules as a paste.
std::string keyFileText(std::string_view key);
KeyParse parseKeyFile(std::string_view bytes);
// "Should this clipboard text be taken as the tester key now?" for the key step of Setup (and Settings' Change key, which opens it). True
// only when the key box is showing, no key is saved yet, the clipboard has changed since the launcher last examined it (`sequence`,
// Windows' GetClipboardSequenceNumber, differs from `lastExamined`; 0 means the clipboard could not be asked and is never taken) and the text
// passes parseTesterKey, the check a Paste uses. The caller records `sequence` as examined whenever the box was showing with no key saved
// (taken or not), so a refused text is not looked at again until the clipboard changes. Nothing here keeps or logs the text.
bool shouldTakeClipboardKey(bool keyBoxShowing, bool keySaved, unsigned long sequence, unsigned long lastExamined, std::string_view text);

// --- the relay address request ----------------------------------------------------------------------------------------------
constexpr const char* kRelayEndpoint = "https://d1reimagined.com/api/tester/relay";
constexpr std::size_t kRelayBodyMax = 16 * 1024;  // the answer is read up to this many bytes
constexpr std::size_t kRelayUrlMax = 512;
constexpr std::size_t kServerMessageMax = 200;  // characters shown from the server's "message"
// wss:// then at least one character; at most 512 bytes; printable ASCII only, no blanks, no quotes (" ' `), no control characters.
bool relayUrlOk(std::string_view url);
// The server's text made safe to show: invalid UTF-8, control characters (also line ends and tabs), the Unicode line and paragraph
// separators and the bidirectional overrides are removed, runs of blanks become one, the ends are trimmed, and it is cut at
// kServerMessageMax characters (with "..." when it was longer).
std::string cleanServerMessage(std::string_view raw);

// A Retry-After header (seconds) as whole minutes, rounded up, at least 1; 0 for no number (a date, empty, too long).
int retryAfterMinutesOf(std::string_view header);

enum class RelayResult { Ok, KeyRefused, TooMany, Paused, Unreachable, Unknown };
struct RelayAnswer {
    RelayResult result = RelayResult::Unreachable;
    int status = 0;            // the HTTP status, 0 when there was no answer
    std::string url;           // the address: only for Ok. Never printed or stored anywhere but the child environment
    std::string message;       // the server's "message", cleaned ("" when none)
    std::string tester;        // Ok: the tester id from "tester" when it is valid (d1l/tester_id.h), else ""; never fails the start
    int retryAfterMinutes = 0; // 429: Retry-After in whole minutes, rounded up, at least 1; 0 when the answer gave none
};
// `status` 0 = no connection. 200 needs {"relay_url": <valid address>} (else Unknown) and also reads "tester" (kept only when a valid tester id); 401 and 403 KeyRefused; 429 TooMany; 503 Paused;
// anything else Unknown. `body` is read up to kRelayBodyMax bytes (a longer answer is Unknown on a 200 and has no message otherwise).
// `retryAfter` is the Retry-After header (seconds; a date is ignored).
RelayAnswer parseRelayAnswer(int status, std::string_view body, std::string_view retryAfter);
// The dialog for a refusal: `openKeyBox` says the main button opens the key box (a refused key). Ok has no dialog (empty text).
struct RelayDialog {
    std::string title, text;
    bool openKeyBox = false;
};
RelayDialog relayDialog(const RelayAnswer& a);

// --- exit codes 75 and 76 of the session script ------------------------------------------------------------------------------
constexpr unsigned long kExitServersFull = 75;  // the relay said "refused: server full"
constexpr unsigned long kExitKeyNew = 76;       // the relay said "refused: unknown key": the VPS has not learned a new key yet
constexpr int kFullWaitSeconds = 30;
constexpr int kKeyNewWaitSeconds = 15;
constexpr int kKeyNewMaxSeconds = 180;  // all the waiting for a new key, then the key dialog
enum class RetryKind { None, Full, KeyNew };
RetryKind retryKindForExit(unsigned long exitCode);
struct RetryStep {
    bool retry = false;     // wait and start again (false: give up; for KeyNew that is the key dialog)
    int waitSeconds = 0;
};
// `retriesDone`: how many times this kind has already started the script again in this Play. Full never gives up (until Cancel).
RetryStep nextRetry(RetryKind kind, int retriesDone);
// Whole seconds left of a wait of `waitSeconds` after `elapsedMs` (rounded up, never below 0).
int secondsLeft(int waitSeconds, long long elapsedMs);
// The two lines of the waiting screen: the title, and the sentence with the countdown.
std::string retryTitle(RetryKind kind);
std::string retryText(RetryKind kind, int secondsLeft);
// Shown when a new key is still not known after kKeyNewMaxSeconds.
std::string keyNewGaveUpText();
// A hosted start that has run this long with no emulator yet is waiting on our servers (the connection program waits up to about 5 minutes
// for the servers to set up the session); the detail line then says so in plain words instead of leaving a bare counter. "" before that,
// and once the emulator has started.
constexpr int kHostedSlowSeconds = 20;
std::string hostedWaitDetail(long long secondsSinceStart, bool emulatorStarted);

// --- the child's environment -----------------------------------------------------------------------------------------------
constexpr const wchar_t* kRelayUrlEnv = L"D1_LAUNCHER_RELAY_URL";
// An environment block (NAME=value entries, each ending in a NUL, one more NUL at the end) made of `current` (entries as
// GetEnvironmentStringsW lists them, without the final NUL) plus NAME=value; an entry of the same NAME (any case) is dropped first.
// Entries are sorted by name (case-insensitively), as CreateProcess documents. Only for CreateProcess's lpEnvironment: this process'
// own environment is never changed.
std::wstring childEnvironmentBlock(const std::vector<std::wstring>& current, std::wstring_view name, std::wstring_view value);

// --- text from the script's output that a window shows ------------------------------------------------------------------------
// The start screen's last log line: nothing in hosted mode (the caller shows its own words), the line with the secrets hidden otherwise.
std::string windowLogLine(std::string_view line, bool hostedMode, const std::vector<std::string>& secrets);
// The boot script's refusal line "The game's emulator ...", fit to show; "" for any other refusal.
std::string emulatorRefusalLine(std::string_view refused, const std::vector<std::string>& secrets);
// After a failed start in tester mode the Setup screen opens behind the dialog when the boot left a refusal (`refused`, boot-refused.txt) or
// an error (`bootErr`), except when the refusal starts "The game's emulator ": the emulator ended, and Setup is not the problem.
bool setupOpensAfterFailure(bool tester, std::string_view refused, std::string_view bootErr);
// The start-failure dialog. First, when `emulatorLog` (the emulator log of this run, may be empty) has a known fatal line (d1l::fatalExplanation),
// that table's explanation alone, never the log line, in either mode. Else in hosted mode: the first line of `refused` when it begins "The game's
// emulator " (the boot script's fixed wording; hidden secrets, 300 characters at most, refused if it holds a path, address or key) and a sentence
// asking for a bug report, or else one plain sentence and no log text; otherwise startFailureText with the secrets hidden.
std::string windowFailureText(std::string_view refused, std::string_view bootErr, std::string_view logTail, std::string_view logPath,
                              bool tester, bool hostedMode, const std::vector<std::string>& secrets, std::string_view emulatorLog = {});
// The dry-run problem lines of the preflight dialog: secrets hidden; in hosted mode also without a line that names the servers.
std::string windowProblemLines(std::string_view lines, bool hostedMode, const std::vector<std::string>& secrets);

// --- why a session on our servers ended -------------------------------------------------------------------------------------
// After the game closed: what the connection program (d1-relay) wrote to relay.log and relay.err.log says whether the servers ended
// the session for good. The outcome is the last "d1-relay: ended: ..." or "d1-relay: refused: ..." line that comes after a
// "d1-relay: ready ..." line (a refusal before any ready line is a failed start, which has its own dialogs). No such line: a normal end.
// Only fixed words are ever shown: nothing from the logs is echoed.
enum class SessionEnd { Normal, StaffEnded, Replaced, UnknownKey, ServerFull, Other };
SessionEnd sessionEndKind(std::string_view relayLog, std::string_view relayErr);
// A fixed word for the launcher's event log ("" for Normal).
const char* sessionEndWord(SessionEnd kind);
// The dialog text for the player ("" for Normal).
std::string sessionEndedText(SessionEnd kind);
std::string sessionEndedText(std::string_view relayLog, std::string_view relayErr);

}  // namespace d1l
