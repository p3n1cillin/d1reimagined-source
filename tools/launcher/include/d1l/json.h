// SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
// SPDX-License-Identifier: GPL-2.0-or-later
// D1 Reimagined launcher - a small JSON value with parse and serialize.
// Enough for the emulator's config.json and upstream's builds.json: objects keep
// their key order, numbers keep their original text so a file that is read,
// edited and written back changes only what was edited.
#pragma once

#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace d1l {

class Json {
public:
    enum class Type { Null, Bool, Number, String, Array, Object };

    Json() = default;
    static Json boolean(bool v);
    static Json number(long long v);
    static Json string(std::string v);
    static Json object();

    // Returns false and fills `error` (with a byte offset) on malformed input.
    static bool parse(std::string_view text, Json& out, std::string& error);
    std::string dump(int indent = 2) const;

    Type type() const { return type_; }
    bool isObject() const { return type_ == Type::Object; }
    bool isString() const { return type_ == Type::String; }
    bool asBool(bool fallback = false) const { return type_ == Type::Bool ? bool_ : fallback; }
    long long asInt(long long fallback = 0) const;
    const std::string& asString() const { return text_; }

    // Object access. find() returns nullptr when absent or not an object.
    const Json* find(std::string_view key) const;
    Json* find(std::string_view key);
    // Returns the member, creating it (as null) and turning a null value into an object.
    Json& operator[](std::string_view key);
    const std::vector<std::pair<std::string, Json>>& members() const { return members_; }
    const std::vector<Json>& items() const { return items_; }

private:
    void dumpTo(std::string& out, int indent, int depth) const;

    Type type_ = Type::Null;
    bool bool_ = false;
    std::string text_;  // string value, or the number's source text
    std::vector<Json> items_;
    std::vector<std::pair<std::string, Json>> members_;

    friend class JsonParser;
};

}  // namespace d1l
