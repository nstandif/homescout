import { createRequire } from "node:module";
var __create = Object.create;
var __getProtoOf = Object.getPrototypeOf;
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
function __accessProp(key) {
  return this[key];
}
var __toESMCache_node;
var __toESMCache_esm;
var __toESM = (mod, isNodeMode, target) => {
  var canCache = mod != null && typeof mod === "object";
  if (canCache) {
    var cache = isNodeMode ? __toESMCache_node ??= new WeakMap : __toESMCache_esm ??= new WeakMap;
    var cached = cache.get(mod);
    if (cached)
      return cached;
  }
  target = mod != null ? __create(__getProtoOf(mod)) : {};
  const to = isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target;
  for (let key of __getOwnPropNames(mod))
    if (!__hasOwnProp.call(to, key))
      __defProp(to, key, {
        get: __accessProp.bind(mod, key),
        enumerable: true
      });
  if (canCache)
    cache.set(mod, to);
  return to;
};
var __commonJS = (cb, mod) => () => (mod || cb((mod = { exports: {} }).exports, mod), mod.exports);
var __require = /* @__PURE__ */ createRequire(import.meta.url);

// node_modules/commander/lib/error.js
var require_error = __commonJS((exports) => {
  class CommanderError extends Error {
    constructor(exitCode, code, message) {
      super(message);
      Error.captureStackTrace(this, this.constructor);
      this.name = this.constructor.name;
      this.code = code;
      this.exitCode = exitCode;
      this.nestedError = undefined;
    }
  }

  class InvalidArgumentError extends CommanderError {
    constructor(message) {
      super(1, "commander.invalidArgument", message);
      Error.captureStackTrace(this, this.constructor);
      this.name = this.constructor.name;
    }
  }
  exports.CommanderError = CommanderError;
  exports.InvalidArgumentError = InvalidArgumentError;
});

// node_modules/commander/lib/argument.js
var require_argument = __commonJS((exports) => {
  var { InvalidArgumentError } = require_error();

  class Argument {
    constructor(name, description) {
      this.description = description || "";
      this.variadic = false;
      this.parseArg = undefined;
      this.defaultValue = undefined;
      this.defaultValueDescription = undefined;
      this.argChoices = undefined;
      switch (name[0]) {
        case "<":
          this.required = true;
          this._name = name.slice(1, -1);
          break;
        case "[":
          this.required = false;
          this._name = name.slice(1, -1);
          break;
        default:
          this.required = true;
          this._name = name;
          break;
      }
      if (this._name.length > 3 && this._name.slice(-3) === "...") {
        this.variadic = true;
        this._name = this._name.slice(0, -3);
      }
    }
    name() {
      return this._name;
    }
    _concatValue(value, previous) {
      if (previous === this.defaultValue || !Array.isArray(previous)) {
        return [value];
      }
      return previous.concat(value);
    }
    default(value, description) {
      this.defaultValue = value;
      this.defaultValueDescription = description;
      return this;
    }
    argParser(fn) {
      this.parseArg = fn;
      return this;
    }
    choices(values) {
      this.argChoices = values.slice();
      this.parseArg = (arg, previous) => {
        if (!this.argChoices.includes(arg)) {
          throw new InvalidArgumentError(`Allowed choices are ${this.argChoices.join(", ")}.`);
        }
        if (this.variadic) {
          return this._concatValue(arg, previous);
        }
        return arg;
      };
      return this;
    }
    argRequired() {
      this.required = true;
      return this;
    }
    argOptional() {
      this.required = false;
      return this;
    }
  }
  function humanReadableArgName(arg) {
    const nameOutput = arg.name() + (arg.variadic === true ? "..." : "");
    return arg.required ? "<" + nameOutput + ">" : "[" + nameOutput + "]";
  }
  exports.Argument = Argument;
  exports.humanReadableArgName = humanReadableArgName;
});

// node_modules/commander/lib/help.js
var require_help = __commonJS((exports) => {
  var { humanReadableArgName } = require_argument();

  class Help {
    constructor() {
      this.helpWidth = undefined;
      this.minWidthToWrap = 40;
      this.sortSubcommands = false;
      this.sortOptions = false;
      this.showGlobalOptions = false;
    }
    prepareContext(contextOptions) {
      this.helpWidth = this.helpWidth ?? contextOptions.helpWidth ?? 80;
    }
    visibleCommands(cmd) {
      const visibleCommands = cmd.commands.filter((cmd2) => !cmd2._hidden);
      const helpCommand = cmd._getHelpCommand();
      if (helpCommand && !helpCommand._hidden) {
        visibleCommands.push(helpCommand);
      }
      if (this.sortSubcommands) {
        visibleCommands.sort((a, b) => {
          return a.name().localeCompare(b.name());
        });
      }
      return visibleCommands;
    }
    compareOptions(a, b) {
      const getSortKey = (option) => {
        return option.short ? option.short.replace(/^-/, "") : option.long.replace(/^--/, "");
      };
      return getSortKey(a).localeCompare(getSortKey(b));
    }
    visibleOptions(cmd) {
      const visibleOptions = cmd.options.filter((option) => !option.hidden);
      const helpOption = cmd._getHelpOption();
      if (helpOption && !helpOption.hidden) {
        const removeShort = helpOption.short && cmd._findOption(helpOption.short);
        const removeLong = helpOption.long && cmd._findOption(helpOption.long);
        if (!removeShort && !removeLong) {
          visibleOptions.push(helpOption);
        } else if (helpOption.long && !removeLong) {
          visibleOptions.push(cmd.createOption(helpOption.long, helpOption.description));
        } else if (helpOption.short && !removeShort) {
          visibleOptions.push(cmd.createOption(helpOption.short, helpOption.description));
        }
      }
      if (this.sortOptions) {
        visibleOptions.sort(this.compareOptions);
      }
      return visibleOptions;
    }
    visibleGlobalOptions(cmd) {
      if (!this.showGlobalOptions)
        return [];
      const globalOptions = [];
      for (let ancestorCmd = cmd.parent;ancestorCmd; ancestorCmd = ancestorCmd.parent) {
        const visibleOptions = ancestorCmd.options.filter((option) => !option.hidden);
        globalOptions.push(...visibleOptions);
      }
      if (this.sortOptions) {
        globalOptions.sort(this.compareOptions);
      }
      return globalOptions;
    }
    visibleArguments(cmd) {
      if (cmd._argsDescription) {
        cmd.registeredArguments.forEach((argument) => {
          argument.description = argument.description || cmd._argsDescription[argument.name()] || "";
        });
      }
      if (cmd.registeredArguments.find((argument) => argument.description)) {
        return cmd.registeredArguments;
      }
      return [];
    }
    subcommandTerm(cmd) {
      const args = cmd.registeredArguments.map((arg) => humanReadableArgName(arg)).join(" ");
      return cmd._name + (cmd._aliases[0] ? "|" + cmd._aliases[0] : "") + (cmd.options.length ? " [options]" : "") + (args ? " " + args : "");
    }
    optionTerm(option) {
      return option.flags;
    }
    argumentTerm(argument) {
      return argument.name();
    }
    longestSubcommandTermLength(cmd, helper) {
      return helper.visibleCommands(cmd).reduce((max, command) => {
        return Math.max(max, this.displayWidth(helper.styleSubcommandTerm(helper.subcommandTerm(command))));
      }, 0);
    }
    longestOptionTermLength(cmd, helper) {
      return helper.visibleOptions(cmd).reduce((max, option) => {
        return Math.max(max, this.displayWidth(helper.styleOptionTerm(helper.optionTerm(option))));
      }, 0);
    }
    longestGlobalOptionTermLength(cmd, helper) {
      return helper.visibleGlobalOptions(cmd).reduce((max, option) => {
        return Math.max(max, this.displayWidth(helper.styleOptionTerm(helper.optionTerm(option))));
      }, 0);
    }
    longestArgumentTermLength(cmd, helper) {
      return helper.visibleArguments(cmd).reduce((max, argument) => {
        return Math.max(max, this.displayWidth(helper.styleArgumentTerm(helper.argumentTerm(argument))));
      }, 0);
    }
    commandUsage(cmd) {
      let cmdName = cmd._name;
      if (cmd._aliases[0]) {
        cmdName = cmdName + "|" + cmd._aliases[0];
      }
      let ancestorCmdNames = "";
      for (let ancestorCmd = cmd.parent;ancestorCmd; ancestorCmd = ancestorCmd.parent) {
        ancestorCmdNames = ancestorCmd.name() + " " + ancestorCmdNames;
      }
      return ancestorCmdNames + cmdName + " " + cmd.usage();
    }
    commandDescription(cmd) {
      return cmd.description();
    }
    subcommandDescription(cmd) {
      return cmd.summary() || cmd.description();
    }
    optionDescription(option) {
      const extraInfo = [];
      if (option.argChoices) {
        extraInfo.push(`choices: ${option.argChoices.map((choice) => JSON.stringify(choice)).join(", ")}`);
      }
      if (option.defaultValue !== undefined) {
        const showDefault = option.required || option.optional || option.isBoolean() && typeof option.defaultValue === "boolean";
        if (showDefault) {
          extraInfo.push(`default: ${option.defaultValueDescription || JSON.stringify(option.defaultValue)}`);
        }
      }
      if (option.presetArg !== undefined && option.optional) {
        extraInfo.push(`preset: ${JSON.stringify(option.presetArg)}`);
      }
      if (option.envVar !== undefined) {
        extraInfo.push(`env: ${option.envVar}`);
      }
      if (extraInfo.length > 0) {
        return `${option.description} (${extraInfo.join(", ")})`;
      }
      return option.description;
    }
    argumentDescription(argument) {
      const extraInfo = [];
      if (argument.argChoices) {
        extraInfo.push(`choices: ${argument.argChoices.map((choice) => JSON.stringify(choice)).join(", ")}`);
      }
      if (argument.defaultValue !== undefined) {
        extraInfo.push(`default: ${argument.defaultValueDescription || JSON.stringify(argument.defaultValue)}`);
      }
      if (extraInfo.length > 0) {
        const extraDescription = `(${extraInfo.join(", ")})`;
        if (argument.description) {
          return `${argument.description} ${extraDescription}`;
        }
        return extraDescription;
      }
      return argument.description;
    }
    formatHelp(cmd, helper) {
      const termWidth = helper.padWidth(cmd, helper);
      const helpWidth = helper.helpWidth ?? 80;
      function callFormatItem(term, description) {
        return helper.formatItem(term, termWidth, description, helper);
      }
      let output = [
        `${helper.styleTitle("Usage:")} ${helper.styleUsage(helper.commandUsage(cmd))}`,
        ""
      ];
      const commandDescription = helper.commandDescription(cmd);
      if (commandDescription.length > 0) {
        output = output.concat([
          helper.boxWrap(helper.styleCommandDescription(commandDescription), helpWidth),
          ""
        ]);
      }
      const argumentList = helper.visibleArguments(cmd).map((argument) => {
        return callFormatItem(helper.styleArgumentTerm(helper.argumentTerm(argument)), helper.styleArgumentDescription(helper.argumentDescription(argument)));
      });
      if (argumentList.length > 0) {
        output = output.concat([
          helper.styleTitle("Arguments:"),
          ...argumentList,
          ""
        ]);
      }
      const optionList = helper.visibleOptions(cmd).map((option) => {
        return callFormatItem(helper.styleOptionTerm(helper.optionTerm(option)), helper.styleOptionDescription(helper.optionDescription(option)));
      });
      if (optionList.length > 0) {
        output = output.concat([
          helper.styleTitle("Options:"),
          ...optionList,
          ""
        ]);
      }
      if (helper.showGlobalOptions) {
        const globalOptionList = helper.visibleGlobalOptions(cmd).map((option) => {
          return callFormatItem(helper.styleOptionTerm(helper.optionTerm(option)), helper.styleOptionDescription(helper.optionDescription(option)));
        });
        if (globalOptionList.length > 0) {
          output = output.concat([
            helper.styleTitle("Global Options:"),
            ...globalOptionList,
            ""
          ]);
        }
      }
      const commandList = helper.visibleCommands(cmd).map((cmd2) => {
        return callFormatItem(helper.styleSubcommandTerm(helper.subcommandTerm(cmd2)), helper.styleSubcommandDescription(helper.subcommandDescription(cmd2)));
      });
      if (commandList.length > 0) {
        output = output.concat([
          helper.styleTitle("Commands:"),
          ...commandList,
          ""
        ]);
      }
      return output.join(`
`);
    }
    displayWidth(str) {
      return stripColor(str).length;
    }
    styleTitle(str) {
      return str;
    }
    styleUsage(str) {
      return str.split(" ").map((word) => {
        if (word === "[options]")
          return this.styleOptionText(word);
        if (word === "[command]")
          return this.styleSubcommandText(word);
        if (word[0] === "[" || word[0] === "<")
          return this.styleArgumentText(word);
        return this.styleCommandText(word);
      }).join(" ");
    }
    styleCommandDescription(str) {
      return this.styleDescriptionText(str);
    }
    styleOptionDescription(str) {
      return this.styleDescriptionText(str);
    }
    styleSubcommandDescription(str) {
      return this.styleDescriptionText(str);
    }
    styleArgumentDescription(str) {
      return this.styleDescriptionText(str);
    }
    styleDescriptionText(str) {
      return str;
    }
    styleOptionTerm(str) {
      return this.styleOptionText(str);
    }
    styleSubcommandTerm(str) {
      return str.split(" ").map((word) => {
        if (word === "[options]")
          return this.styleOptionText(word);
        if (word[0] === "[" || word[0] === "<")
          return this.styleArgumentText(word);
        return this.styleSubcommandText(word);
      }).join(" ");
    }
    styleArgumentTerm(str) {
      return this.styleArgumentText(str);
    }
    styleOptionText(str) {
      return str;
    }
    styleArgumentText(str) {
      return str;
    }
    styleSubcommandText(str) {
      return str;
    }
    styleCommandText(str) {
      return str;
    }
    padWidth(cmd, helper) {
      return Math.max(helper.longestOptionTermLength(cmd, helper), helper.longestGlobalOptionTermLength(cmd, helper), helper.longestSubcommandTermLength(cmd, helper), helper.longestArgumentTermLength(cmd, helper));
    }
    preformatted(str) {
      return /\n[^\S\r\n]/.test(str);
    }
    formatItem(term, termWidth, description, helper) {
      const itemIndent = 2;
      const itemIndentStr = " ".repeat(itemIndent);
      if (!description)
        return itemIndentStr + term;
      const paddedTerm = term.padEnd(termWidth + term.length - helper.displayWidth(term));
      const spacerWidth = 2;
      const helpWidth = this.helpWidth ?? 80;
      const remainingWidth = helpWidth - termWidth - spacerWidth - itemIndent;
      let formattedDescription;
      if (remainingWidth < this.minWidthToWrap || helper.preformatted(description)) {
        formattedDescription = description;
      } else {
        const wrappedDescription = helper.boxWrap(description, remainingWidth);
        formattedDescription = wrappedDescription.replace(/\n/g, `
` + " ".repeat(termWidth + spacerWidth));
      }
      return itemIndentStr + paddedTerm + " ".repeat(spacerWidth) + formattedDescription.replace(/\n/g, `
${itemIndentStr}`);
    }
    boxWrap(str, width) {
      if (width < this.minWidthToWrap)
        return str;
      const rawLines = str.split(/\r\n|\n/);
      const chunkPattern = /[\s]*[^\s]+/g;
      const wrappedLines = [];
      rawLines.forEach((line) => {
        const chunks = line.match(chunkPattern);
        if (chunks === null) {
          wrappedLines.push("");
          return;
        }
        let sumChunks = [chunks.shift()];
        let sumWidth = this.displayWidth(sumChunks[0]);
        chunks.forEach((chunk) => {
          const visibleWidth = this.displayWidth(chunk);
          if (sumWidth + visibleWidth <= width) {
            sumChunks.push(chunk);
            sumWidth += visibleWidth;
            return;
          }
          wrappedLines.push(sumChunks.join(""));
          const nextChunk = chunk.trimStart();
          sumChunks = [nextChunk];
          sumWidth = this.displayWidth(nextChunk);
        });
        wrappedLines.push(sumChunks.join(""));
      });
      return wrappedLines.join(`
`);
    }
  }
  function stripColor(str) {
    const sgrPattern = /\x1b\[\d*(;\d*)*m/g;
    return str.replace(sgrPattern, "");
  }
  exports.Help = Help;
  exports.stripColor = stripColor;
});

// node_modules/commander/lib/option.js
var require_option = __commonJS((exports) => {
  var { InvalidArgumentError } = require_error();

  class Option {
    constructor(flags, description) {
      this.flags = flags;
      this.description = description || "";
      this.required = flags.includes("<");
      this.optional = flags.includes("[");
      this.variadic = /\w\.\.\.[>\]]$/.test(flags);
      this.mandatory = false;
      const optionFlags = splitOptionFlags(flags);
      this.short = optionFlags.shortFlag;
      this.long = optionFlags.longFlag;
      this.negate = false;
      if (this.long) {
        this.negate = this.long.startsWith("--no-");
      }
      this.defaultValue = undefined;
      this.defaultValueDescription = undefined;
      this.presetArg = undefined;
      this.envVar = undefined;
      this.parseArg = undefined;
      this.hidden = false;
      this.argChoices = undefined;
      this.conflictsWith = [];
      this.implied = undefined;
    }
    default(value, description) {
      this.defaultValue = value;
      this.defaultValueDescription = description;
      return this;
    }
    preset(arg) {
      this.presetArg = arg;
      return this;
    }
    conflicts(names) {
      this.conflictsWith = this.conflictsWith.concat(names);
      return this;
    }
    implies(impliedOptionValues) {
      let newImplied = impliedOptionValues;
      if (typeof impliedOptionValues === "string") {
        newImplied = { [impliedOptionValues]: true };
      }
      this.implied = Object.assign(this.implied || {}, newImplied);
      return this;
    }
    env(name) {
      this.envVar = name;
      return this;
    }
    argParser(fn) {
      this.parseArg = fn;
      return this;
    }
    makeOptionMandatory(mandatory = true) {
      this.mandatory = !!mandatory;
      return this;
    }
    hideHelp(hide = true) {
      this.hidden = !!hide;
      return this;
    }
    _concatValue(value, previous) {
      if (previous === this.defaultValue || !Array.isArray(previous)) {
        return [value];
      }
      return previous.concat(value);
    }
    choices(values) {
      this.argChoices = values.slice();
      this.parseArg = (arg, previous) => {
        if (!this.argChoices.includes(arg)) {
          throw new InvalidArgumentError(`Allowed choices are ${this.argChoices.join(", ")}.`);
        }
        if (this.variadic) {
          return this._concatValue(arg, previous);
        }
        return arg;
      };
      return this;
    }
    name() {
      if (this.long) {
        return this.long.replace(/^--/, "");
      }
      return this.short.replace(/^-/, "");
    }
    attributeName() {
      if (this.negate) {
        return camelcase(this.name().replace(/^no-/, ""));
      }
      return camelcase(this.name());
    }
    is(arg) {
      return this.short === arg || this.long === arg;
    }
    isBoolean() {
      return !this.required && !this.optional && !this.negate;
    }
  }

  class DualOptions {
    constructor(options) {
      this.positiveOptions = new Map;
      this.negativeOptions = new Map;
      this.dualOptions = new Set;
      options.forEach((option) => {
        if (option.negate) {
          this.negativeOptions.set(option.attributeName(), option);
        } else {
          this.positiveOptions.set(option.attributeName(), option);
        }
      });
      this.negativeOptions.forEach((value, key) => {
        if (this.positiveOptions.has(key)) {
          this.dualOptions.add(key);
        }
      });
    }
    valueFromOption(value, option) {
      const optionKey = option.attributeName();
      if (!this.dualOptions.has(optionKey))
        return true;
      const preset = this.negativeOptions.get(optionKey).presetArg;
      const negativeValue = preset !== undefined ? preset : false;
      return option.negate === (negativeValue === value);
    }
  }
  function camelcase(str) {
    return str.split("-").reduce((str2, word) => {
      return str2 + word[0].toUpperCase() + word.slice(1);
    });
  }
  function splitOptionFlags(flags) {
    let shortFlag;
    let longFlag;
    const shortFlagExp = /^-[^-]$/;
    const longFlagExp = /^--[^-]/;
    const flagParts = flags.split(/[ |,]+/).concat("guard");
    if (shortFlagExp.test(flagParts[0]))
      shortFlag = flagParts.shift();
    if (longFlagExp.test(flagParts[0]))
      longFlag = flagParts.shift();
    if (!shortFlag && shortFlagExp.test(flagParts[0]))
      shortFlag = flagParts.shift();
    if (!shortFlag && longFlagExp.test(flagParts[0])) {
      shortFlag = longFlag;
      longFlag = flagParts.shift();
    }
    if (flagParts[0].startsWith("-")) {
      const unsupportedFlag = flagParts[0];
      const baseError = `option creation failed due to '${unsupportedFlag}' in option flags '${flags}'`;
      if (/^-[^-][^-]/.test(unsupportedFlag))
        throw new Error(`${baseError}
- a short flag is a single dash and a single character
  - either use a single dash and a single character (for a short flag)
  - or use a double dash for a long option (and can have two, like '--ws, --workspace')`);
      if (shortFlagExp.test(unsupportedFlag))
        throw new Error(`${baseError}
- too many short flags`);
      if (longFlagExp.test(unsupportedFlag))
        throw new Error(`${baseError}
- too many long flags`);
      throw new Error(`${baseError}
- unrecognised flag format`);
    }
    if (shortFlag === undefined && longFlag === undefined)
      throw new Error(`option creation failed due to no flags found in '${flags}'.`);
    return { shortFlag, longFlag };
  }
  exports.Option = Option;
  exports.DualOptions = DualOptions;
});

// node_modules/commander/lib/suggestSimilar.js
var require_suggestSimilar = __commonJS((exports) => {
  var maxDistance = 3;
  function editDistance(a, b) {
    if (Math.abs(a.length - b.length) > maxDistance)
      return Math.max(a.length, b.length);
    const d = [];
    for (let i = 0;i <= a.length; i++) {
      d[i] = [i];
    }
    for (let j = 0;j <= b.length; j++) {
      d[0][j] = j;
    }
    for (let j = 1;j <= b.length; j++) {
      for (let i = 1;i <= a.length; i++) {
        let cost = 1;
        if (a[i - 1] === b[j - 1]) {
          cost = 0;
        } else {
          cost = 1;
        }
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
      }
    }
    return d[a.length][b.length];
  }
  function suggestSimilar(word, candidates) {
    if (!candidates || candidates.length === 0)
      return "";
    candidates = Array.from(new Set(candidates));
    const searchingOptions = word.startsWith("--");
    if (searchingOptions) {
      word = word.slice(2);
      candidates = candidates.map((candidate) => candidate.slice(2));
    }
    let similar = [];
    let bestDistance = maxDistance;
    const minSimilarity = 0.4;
    candidates.forEach((candidate) => {
      if (candidate.length <= 1)
        return;
      const distance = editDistance(word, candidate);
      const length = Math.max(word.length, candidate.length);
      const similarity = (length - distance) / length;
      if (similarity > minSimilarity) {
        if (distance < bestDistance) {
          bestDistance = distance;
          similar = [candidate];
        } else if (distance === bestDistance) {
          similar.push(candidate);
        }
      }
    });
    similar.sort((a, b) => a.localeCompare(b));
    if (searchingOptions) {
      similar = similar.map((candidate) => `--${candidate}`);
    }
    if (similar.length > 1) {
      return `
(Did you mean one of ${similar.join(", ")}?)`;
    }
    if (similar.length === 1) {
      return `
(Did you mean ${similar[0]}?)`;
    }
    return "";
  }
  exports.suggestSimilar = suggestSimilar;
});

// node_modules/commander/lib/command.js
var require_command = __commonJS((exports) => {
  var EventEmitter = __require("node:events").EventEmitter;
  var childProcess = __require("node:child_process");
  var path = __require("node:path");
  var fs = __require("node:fs");
  var process2 = __require("node:process");
  var { Argument, humanReadableArgName } = require_argument();
  var { CommanderError } = require_error();
  var { Help, stripColor } = require_help();
  var { Option, DualOptions } = require_option();
  var { suggestSimilar } = require_suggestSimilar();

  class Command extends EventEmitter {
    constructor(name) {
      super();
      this.commands = [];
      this.options = [];
      this.parent = null;
      this._allowUnknownOption = false;
      this._allowExcessArguments = false;
      this.registeredArguments = [];
      this._args = this.registeredArguments;
      this.args = [];
      this.rawArgs = [];
      this.processedArgs = [];
      this._scriptPath = null;
      this._name = name || "";
      this._optionValues = {};
      this._optionValueSources = {};
      this._storeOptionsAsProperties = false;
      this._actionHandler = null;
      this._executableHandler = false;
      this._executableFile = null;
      this._executableDir = null;
      this._defaultCommandName = null;
      this._exitCallback = null;
      this._aliases = [];
      this._combineFlagAndOptionalValue = true;
      this._description = "";
      this._summary = "";
      this._argsDescription = undefined;
      this._enablePositionalOptions = false;
      this._passThroughOptions = false;
      this._lifeCycleHooks = {};
      this._showHelpAfterError = false;
      this._showSuggestionAfterError = true;
      this._savedState = null;
      this._outputConfiguration = {
        writeOut: (str) => process2.stdout.write(str),
        writeErr: (str) => process2.stderr.write(str),
        outputError: (str, write) => write(str),
        getOutHelpWidth: () => process2.stdout.isTTY ? process2.stdout.columns : undefined,
        getErrHelpWidth: () => process2.stderr.isTTY ? process2.stderr.columns : undefined,
        getOutHasColors: () => useColor() ?? (process2.stdout.isTTY && process2.stdout.hasColors?.()),
        getErrHasColors: () => useColor() ?? (process2.stderr.isTTY && process2.stderr.hasColors?.()),
        stripColor: (str) => stripColor(str)
      };
      this._hidden = false;
      this._helpOption = undefined;
      this._addImplicitHelpCommand = undefined;
      this._helpCommand = undefined;
      this._helpConfiguration = {};
    }
    copyInheritedSettings(sourceCommand) {
      this._outputConfiguration = sourceCommand._outputConfiguration;
      this._helpOption = sourceCommand._helpOption;
      this._helpCommand = sourceCommand._helpCommand;
      this._helpConfiguration = sourceCommand._helpConfiguration;
      this._exitCallback = sourceCommand._exitCallback;
      this._storeOptionsAsProperties = sourceCommand._storeOptionsAsProperties;
      this._combineFlagAndOptionalValue = sourceCommand._combineFlagAndOptionalValue;
      this._allowExcessArguments = sourceCommand._allowExcessArguments;
      this._enablePositionalOptions = sourceCommand._enablePositionalOptions;
      this._showHelpAfterError = sourceCommand._showHelpAfterError;
      this._showSuggestionAfterError = sourceCommand._showSuggestionAfterError;
      return this;
    }
    _getCommandAndAncestors() {
      const result = [];
      for (let command = this;command; command = command.parent) {
        result.push(command);
      }
      return result;
    }
    command(nameAndArgs, actionOptsOrExecDesc, execOpts) {
      let desc = actionOptsOrExecDesc;
      let opts = execOpts;
      if (typeof desc === "object" && desc !== null) {
        opts = desc;
        desc = null;
      }
      opts = opts || {};
      const [, name, args] = nameAndArgs.match(/([^ ]+) *(.*)/);
      const cmd = this.createCommand(name);
      if (desc) {
        cmd.description(desc);
        cmd._executableHandler = true;
      }
      if (opts.isDefault)
        this._defaultCommandName = cmd._name;
      cmd._hidden = !!(opts.noHelp || opts.hidden);
      cmd._executableFile = opts.executableFile || null;
      if (args)
        cmd.arguments(args);
      this._registerCommand(cmd);
      cmd.parent = this;
      cmd.copyInheritedSettings(this);
      if (desc)
        return this;
      return cmd;
    }
    createCommand(name) {
      return new Command(name);
    }
    createHelp() {
      return Object.assign(new Help, this.configureHelp());
    }
    configureHelp(configuration) {
      if (configuration === undefined)
        return this._helpConfiguration;
      this._helpConfiguration = configuration;
      return this;
    }
    configureOutput(configuration) {
      if (configuration === undefined)
        return this._outputConfiguration;
      Object.assign(this._outputConfiguration, configuration);
      return this;
    }
    showHelpAfterError(displayHelp = true) {
      if (typeof displayHelp !== "string")
        displayHelp = !!displayHelp;
      this._showHelpAfterError = displayHelp;
      return this;
    }
    showSuggestionAfterError(displaySuggestion = true) {
      this._showSuggestionAfterError = !!displaySuggestion;
      return this;
    }
    addCommand(cmd, opts) {
      if (!cmd._name) {
        throw new Error(`Command passed to .addCommand() must have a name
- specify the name in Command constructor or using .name()`);
      }
      opts = opts || {};
      if (opts.isDefault)
        this._defaultCommandName = cmd._name;
      if (opts.noHelp || opts.hidden)
        cmd._hidden = true;
      this._registerCommand(cmd);
      cmd.parent = this;
      cmd._checkForBrokenPassThrough();
      return this;
    }
    createArgument(name, description) {
      return new Argument(name, description);
    }
    argument(name, description, fn, defaultValue) {
      const argument = this.createArgument(name, description);
      if (typeof fn === "function") {
        argument.default(defaultValue).argParser(fn);
      } else {
        argument.default(fn);
      }
      this.addArgument(argument);
      return this;
    }
    arguments(names) {
      names.trim().split(/ +/).forEach((detail) => {
        this.argument(detail);
      });
      return this;
    }
    addArgument(argument) {
      const previousArgument = this.registeredArguments.slice(-1)[0];
      if (previousArgument && previousArgument.variadic) {
        throw new Error(`only the last argument can be variadic '${previousArgument.name()}'`);
      }
      if (argument.required && argument.defaultValue !== undefined && argument.parseArg === undefined) {
        throw new Error(`a default value for a required argument is never used: '${argument.name()}'`);
      }
      this.registeredArguments.push(argument);
      return this;
    }
    helpCommand(enableOrNameAndArgs, description) {
      if (typeof enableOrNameAndArgs === "boolean") {
        this._addImplicitHelpCommand = enableOrNameAndArgs;
        return this;
      }
      enableOrNameAndArgs = enableOrNameAndArgs ?? "help [command]";
      const [, helpName, helpArgs] = enableOrNameAndArgs.match(/([^ ]+) *(.*)/);
      const helpDescription = description ?? "display help for command";
      const helpCommand = this.createCommand(helpName);
      helpCommand.helpOption(false);
      if (helpArgs)
        helpCommand.arguments(helpArgs);
      if (helpDescription)
        helpCommand.description(helpDescription);
      this._addImplicitHelpCommand = true;
      this._helpCommand = helpCommand;
      return this;
    }
    addHelpCommand(helpCommand, deprecatedDescription) {
      if (typeof helpCommand !== "object") {
        this.helpCommand(helpCommand, deprecatedDescription);
        return this;
      }
      this._addImplicitHelpCommand = true;
      this._helpCommand = helpCommand;
      return this;
    }
    _getHelpCommand() {
      const hasImplicitHelpCommand = this._addImplicitHelpCommand ?? (this.commands.length && !this._actionHandler && !this._findCommand("help"));
      if (hasImplicitHelpCommand) {
        if (this._helpCommand === undefined) {
          this.helpCommand(undefined, undefined);
        }
        return this._helpCommand;
      }
      return null;
    }
    hook(event, listener) {
      const allowedValues = ["preSubcommand", "preAction", "postAction"];
      if (!allowedValues.includes(event)) {
        throw new Error(`Unexpected value for event passed to hook : '${event}'.
Expecting one of '${allowedValues.join("', '")}'`);
      }
      if (this._lifeCycleHooks[event]) {
        this._lifeCycleHooks[event].push(listener);
      } else {
        this._lifeCycleHooks[event] = [listener];
      }
      return this;
    }
    exitOverride(fn) {
      if (fn) {
        this._exitCallback = fn;
      } else {
        this._exitCallback = (err) => {
          if (err.code !== "commander.executeSubCommandAsync") {
            throw err;
          }
        };
      }
      return this;
    }
    _exit(exitCode, code, message) {
      if (this._exitCallback) {
        this._exitCallback(new CommanderError(exitCode, code, message));
      }
      process2.exit(exitCode);
    }
    action(fn) {
      const listener = (args) => {
        const expectedArgsCount = this.registeredArguments.length;
        const actionArgs = args.slice(0, expectedArgsCount);
        if (this._storeOptionsAsProperties) {
          actionArgs[expectedArgsCount] = this;
        } else {
          actionArgs[expectedArgsCount] = this.opts();
        }
        actionArgs.push(this);
        return fn.apply(this, actionArgs);
      };
      this._actionHandler = listener;
      return this;
    }
    createOption(flags, description) {
      return new Option(flags, description);
    }
    _callParseArg(target, value, previous, invalidArgumentMessage) {
      try {
        return target.parseArg(value, previous);
      } catch (err) {
        if (err.code === "commander.invalidArgument") {
          const message = `${invalidArgumentMessage} ${err.message}`;
          this.error(message, { exitCode: err.exitCode, code: err.code });
        }
        throw err;
      }
    }
    _registerOption(option) {
      const matchingOption = option.short && this._findOption(option.short) || option.long && this._findOption(option.long);
      if (matchingOption) {
        const matchingFlag = option.long && this._findOption(option.long) ? option.long : option.short;
        throw new Error(`Cannot add option '${option.flags}'${this._name && ` to command '${this._name}'`} due to conflicting flag '${matchingFlag}'
-  already used by option '${matchingOption.flags}'`);
      }
      this.options.push(option);
    }
    _registerCommand(command) {
      const knownBy = (cmd) => {
        return [cmd.name()].concat(cmd.aliases());
      };
      const alreadyUsed = knownBy(command).find((name) => this._findCommand(name));
      if (alreadyUsed) {
        const existingCmd = knownBy(this._findCommand(alreadyUsed)).join("|");
        const newCmd = knownBy(command).join("|");
        throw new Error(`cannot add command '${newCmd}' as already have command '${existingCmd}'`);
      }
      this.commands.push(command);
    }
    addOption(option) {
      this._registerOption(option);
      const oname = option.name();
      const name = option.attributeName();
      if (option.negate) {
        const positiveLongFlag = option.long.replace(/^--no-/, "--");
        if (!this._findOption(positiveLongFlag)) {
          this.setOptionValueWithSource(name, option.defaultValue === undefined ? true : option.defaultValue, "default");
        }
      } else if (option.defaultValue !== undefined) {
        this.setOptionValueWithSource(name, option.defaultValue, "default");
      }
      const handleOptionValue = (val, invalidValueMessage, valueSource) => {
        if (val == null && option.presetArg !== undefined) {
          val = option.presetArg;
        }
        const oldValue = this.getOptionValue(name);
        if (val !== null && option.parseArg) {
          val = this._callParseArg(option, val, oldValue, invalidValueMessage);
        } else if (val !== null && option.variadic) {
          val = option._concatValue(val, oldValue);
        }
        if (val == null) {
          if (option.negate) {
            val = false;
          } else if (option.isBoolean() || option.optional) {
            val = true;
          } else {
            val = "";
          }
        }
        this.setOptionValueWithSource(name, val, valueSource);
      };
      this.on("option:" + oname, (val) => {
        const invalidValueMessage = `error: option '${option.flags}' argument '${val}' is invalid.`;
        handleOptionValue(val, invalidValueMessage, "cli");
      });
      if (option.envVar) {
        this.on("optionEnv:" + oname, (val) => {
          const invalidValueMessage = `error: option '${option.flags}' value '${val}' from env '${option.envVar}' is invalid.`;
          handleOptionValue(val, invalidValueMessage, "env");
        });
      }
      return this;
    }
    _optionEx(config, flags, description, fn, defaultValue) {
      if (typeof flags === "object" && flags instanceof Option) {
        throw new Error("To add an Option object use addOption() instead of option() or requiredOption()");
      }
      const option = this.createOption(flags, description);
      option.makeOptionMandatory(!!config.mandatory);
      if (typeof fn === "function") {
        option.default(defaultValue).argParser(fn);
      } else if (fn instanceof RegExp) {
        const regex = fn;
        fn = (val, def) => {
          const m = regex.exec(val);
          return m ? m[0] : def;
        };
        option.default(defaultValue).argParser(fn);
      } else {
        option.default(fn);
      }
      return this.addOption(option);
    }
    option(flags, description, parseArg, defaultValue) {
      return this._optionEx({}, flags, description, parseArg, defaultValue);
    }
    requiredOption(flags, description, parseArg, defaultValue) {
      return this._optionEx({ mandatory: true }, flags, description, parseArg, defaultValue);
    }
    combineFlagAndOptionalValue(combine = true) {
      this._combineFlagAndOptionalValue = !!combine;
      return this;
    }
    allowUnknownOption(allowUnknown = true) {
      this._allowUnknownOption = !!allowUnknown;
      return this;
    }
    allowExcessArguments(allowExcess = true) {
      this._allowExcessArguments = !!allowExcess;
      return this;
    }
    enablePositionalOptions(positional = true) {
      this._enablePositionalOptions = !!positional;
      return this;
    }
    passThroughOptions(passThrough = true) {
      this._passThroughOptions = !!passThrough;
      this._checkForBrokenPassThrough();
      return this;
    }
    _checkForBrokenPassThrough() {
      if (this.parent && this._passThroughOptions && !this.parent._enablePositionalOptions) {
        throw new Error(`passThroughOptions cannot be used for '${this._name}' without turning on enablePositionalOptions for parent command(s)`);
      }
    }
    storeOptionsAsProperties(storeAsProperties = true) {
      if (this.options.length) {
        throw new Error("call .storeOptionsAsProperties() before adding options");
      }
      if (Object.keys(this._optionValues).length) {
        throw new Error("call .storeOptionsAsProperties() before setting option values");
      }
      this._storeOptionsAsProperties = !!storeAsProperties;
      return this;
    }
    getOptionValue(key) {
      if (this._storeOptionsAsProperties) {
        return this[key];
      }
      return this._optionValues[key];
    }
    setOptionValue(key, value) {
      return this.setOptionValueWithSource(key, value, undefined);
    }
    setOptionValueWithSource(key, value, source) {
      if (this._storeOptionsAsProperties) {
        this[key] = value;
      } else {
        this._optionValues[key] = value;
      }
      this._optionValueSources[key] = source;
      return this;
    }
    getOptionValueSource(key) {
      return this._optionValueSources[key];
    }
    getOptionValueSourceWithGlobals(key) {
      let source;
      this._getCommandAndAncestors().forEach((cmd) => {
        if (cmd.getOptionValueSource(key) !== undefined) {
          source = cmd.getOptionValueSource(key);
        }
      });
      return source;
    }
    _prepareUserArgs(argv, parseOptions) {
      if (argv !== undefined && !Array.isArray(argv)) {
        throw new Error("first parameter to parse must be array or undefined");
      }
      parseOptions = parseOptions || {};
      if (argv === undefined && parseOptions.from === undefined) {
        if (process2.versions?.electron) {
          parseOptions.from = "electron";
        }
        const execArgv = process2.execArgv ?? [];
        if (execArgv.includes("-e") || execArgv.includes("--eval") || execArgv.includes("-p") || execArgv.includes("--print")) {
          parseOptions.from = "eval";
        }
      }
      if (argv === undefined) {
        argv = process2.argv;
      }
      this.rawArgs = argv.slice();
      let userArgs;
      switch (parseOptions.from) {
        case undefined:
        case "node":
          this._scriptPath = argv[1];
          userArgs = argv.slice(2);
          break;
        case "electron":
          if (process2.defaultApp) {
            this._scriptPath = argv[1];
            userArgs = argv.slice(2);
          } else {
            userArgs = argv.slice(1);
          }
          break;
        case "user":
          userArgs = argv.slice(0);
          break;
        case "eval":
          userArgs = argv.slice(1);
          break;
        default:
          throw new Error(`unexpected parse option { from: '${parseOptions.from}' }`);
      }
      if (!this._name && this._scriptPath)
        this.nameFromFilename(this._scriptPath);
      this._name = this._name || "program";
      return userArgs;
    }
    parse(argv, parseOptions) {
      this._prepareForParse();
      const userArgs = this._prepareUserArgs(argv, parseOptions);
      this._parseCommand([], userArgs);
      return this;
    }
    async parseAsync(argv, parseOptions) {
      this._prepareForParse();
      const userArgs = this._prepareUserArgs(argv, parseOptions);
      await this._parseCommand([], userArgs);
      return this;
    }
    _prepareForParse() {
      if (this._savedState === null) {
        this.saveStateBeforeParse();
      } else {
        this.restoreStateBeforeParse();
      }
    }
    saveStateBeforeParse() {
      this._savedState = {
        _name: this._name,
        _optionValues: { ...this._optionValues },
        _optionValueSources: { ...this._optionValueSources }
      };
    }
    restoreStateBeforeParse() {
      if (this._storeOptionsAsProperties)
        throw new Error(`Can not call parse again when storeOptionsAsProperties is true.
- either make a new Command for each call to parse, or stop storing options as properties`);
      this._name = this._savedState._name;
      this._scriptPath = null;
      this.rawArgs = [];
      this._optionValues = { ...this._savedState._optionValues };
      this._optionValueSources = { ...this._savedState._optionValueSources };
      this.args = [];
      this.processedArgs = [];
    }
    _checkForMissingExecutable(executableFile, executableDir, subcommandName) {
      if (fs.existsSync(executableFile))
        return;
      const executableDirMessage = executableDir ? `searched for local subcommand relative to directory '${executableDir}'` : "no directory for search for local subcommand, use .executableDir() to supply a custom directory";
      const executableMissing = `'${executableFile}' does not exist
 - if '${subcommandName}' is not meant to be an executable command, remove description parameter from '.command()' and use '.description()' instead
 - if the default executable name is not suitable, use the executableFile option to supply a custom name or path
 - ${executableDirMessage}`;
      throw new Error(executableMissing);
    }
    _executeSubCommand(subcommand, args) {
      args = args.slice();
      let launchWithNode = false;
      const sourceExt = [".js", ".ts", ".tsx", ".mjs", ".cjs"];
      function findFile(baseDir, baseName) {
        const localBin = path.resolve(baseDir, baseName);
        if (fs.existsSync(localBin))
          return localBin;
        if (sourceExt.includes(path.extname(baseName)))
          return;
        const foundExt = sourceExt.find((ext) => fs.existsSync(`${localBin}${ext}`));
        if (foundExt)
          return `${localBin}${foundExt}`;
        return;
      }
      this._checkForMissingMandatoryOptions();
      this._checkForConflictingOptions();
      let executableFile = subcommand._executableFile || `${this._name}-${subcommand._name}`;
      let executableDir = this._executableDir || "";
      if (this._scriptPath) {
        let resolvedScriptPath;
        try {
          resolvedScriptPath = fs.realpathSync(this._scriptPath);
        } catch {
          resolvedScriptPath = this._scriptPath;
        }
        executableDir = path.resolve(path.dirname(resolvedScriptPath), executableDir);
      }
      if (executableDir) {
        let localFile = findFile(executableDir, executableFile);
        if (!localFile && !subcommand._executableFile && this._scriptPath) {
          const legacyName = path.basename(this._scriptPath, path.extname(this._scriptPath));
          if (legacyName !== this._name) {
            localFile = findFile(executableDir, `${legacyName}-${subcommand._name}`);
          }
        }
        executableFile = localFile || executableFile;
      }
      launchWithNode = sourceExt.includes(path.extname(executableFile));
      let proc;
      if (process2.platform !== "win32") {
        if (launchWithNode) {
          args.unshift(executableFile);
          args = incrementNodeInspectorPort(process2.execArgv).concat(args);
          proc = childProcess.spawn(process2.argv[0], args, { stdio: "inherit" });
        } else {
          proc = childProcess.spawn(executableFile, args, { stdio: "inherit" });
        }
      } else {
        this._checkForMissingExecutable(executableFile, executableDir, subcommand._name);
        args.unshift(executableFile);
        args = incrementNodeInspectorPort(process2.execArgv).concat(args);
        proc = childProcess.spawn(process2.execPath, args, { stdio: "inherit" });
      }
      if (!proc.killed) {
        const signals = ["SIGUSR1", "SIGUSR2", "SIGTERM", "SIGINT", "SIGHUP"];
        signals.forEach((signal) => {
          process2.on(signal, () => {
            if (proc.killed === false && proc.exitCode === null) {
              proc.kill(signal);
            }
          });
        });
      }
      const exitCallback = this._exitCallback;
      proc.on("close", (code) => {
        code = code ?? 1;
        if (!exitCallback) {
          process2.exit(code);
        } else {
          exitCallback(new CommanderError(code, "commander.executeSubCommandAsync", "(close)"));
        }
      });
      proc.on("error", (err) => {
        if (err.code === "ENOENT") {
          this._checkForMissingExecutable(executableFile, executableDir, subcommand._name);
        } else if (err.code === "EACCES") {
          throw new Error(`'${executableFile}' not executable`);
        }
        if (!exitCallback) {
          process2.exit(1);
        } else {
          const wrappedError = new CommanderError(1, "commander.executeSubCommandAsync", "(error)");
          wrappedError.nestedError = err;
          exitCallback(wrappedError);
        }
      });
      this.runningCommand = proc;
    }
    _dispatchSubcommand(commandName, operands, unknown) {
      const subCommand = this._findCommand(commandName);
      if (!subCommand)
        this.help({ error: true });
      subCommand._prepareForParse();
      let promiseChain;
      promiseChain = this._chainOrCallSubCommandHook(promiseChain, subCommand, "preSubcommand");
      promiseChain = this._chainOrCall(promiseChain, () => {
        if (subCommand._executableHandler) {
          this._executeSubCommand(subCommand, operands.concat(unknown));
        } else {
          return subCommand._parseCommand(operands, unknown);
        }
      });
      return promiseChain;
    }
    _dispatchHelpCommand(subcommandName) {
      if (!subcommandName) {
        this.help();
      }
      const subCommand = this._findCommand(subcommandName);
      if (subCommand && !subCommand._executableHandler) {
        subCommand.help();
      }
      return this._dispatchSubcommand(subcommandName, [], [this._getHelpOption()?.long ?? this._getHelpOption()?.short ?? "--help"]);
    }
    _checkNumberOfArguments() {
      this.registeredArguments.forEach((arg, i) => {
        if (arg.required && this.args[i] == null) {
          this.missingArgument(arg.name());
        }
      });
      if (this.registeredArguments.length > 0 && this.registeredArguments[this.registeredArguments.length - 1].variadic) {
        return;
      }
      if (this.args.length > this.registeredArguments.length) {
        this._excessArguments(this.args);
      }
    }
    _processArguments() {
      const myParseArg = (argument, value, previous) => {
        let parsedValue = value;
        if (value !== null && argument.parseArg) {
          const invalidValueMessage = `error: command-argument value '${value}' is invalid for argument '${argument.name()}'.`;
          parsedValue = this._callParseArg(argument, value, previous, invalidValueMessage);
        }
        return parsedValue;
      };
      this._checkNumberOfArguments();
      const processedArgs = [];
      this.registeredArguments.forEach((declaredArg, index) => {
        let value = declaredArg.defaultValue;
        if (declaredArg.variadic) {
          if (index < this.args.length) {
            value = this.args.slice(index);
            if (declaredArg.parseArg) {
              value = value.reduce((processed, v) => {
                return myParseArg(declaredArg, v, processed);
              }, declaredArg.defaultValue);
            }
          } else if (value === undefined) {
            value = [];
          }
        } else if (index < this.args.length) {
          value = this.args[index];
          if (declaredArg.parseArg) {
            value = myParseArg(declaredArg, value, declaredArg.defaultValue);
          }
        }
        processedArgs[index] = value;
      });
      this.processedArgs = processedArgs;
    }
    _chainOrCall(promise, fn) {
      if (promise && promise.then && typeof promise.then === "function") {
        return promise.then(() => fn());
      }
      return fn();
    }
    _chainOrCallHooks(promise, event) {
      let result = promise;
      const hooks = [];
      this._getCommandAndAncestors().reverse().filter((cmd) => cmd._lifeCycleHooks[event] !== undefined).forEach((hookedCommand) => {
        hookedCommand._lifeCycleHooks[event].forEach((callback) => {
          hooks.push({ hookedCommand, callback });
        });
      });
      if (event === "postAction") {
        hooks.reverse();
      }
      hooks.forEach((hookDetail) => {
        result = this._chainOrCall(result, () => {
          return hookDetail.callback(hookDetail.hookedCommand, this);
        });
      });
      return result;
    }
    _chainOrCallSubCommandHook(promise, subCommand, event) {
      let result = promise;
      if (this._lifeCycleHooks[event] !== undefined) {
        this._lifeCycleHooks[event].forEach((hook) => {
          result = this._chainOrCall(result, () => {
            return hook(this, subCommand);
          });
        });
      }
      return result;
    }
    _parseCommand(operands, unknown) {
      const parsed = this.parseOptions(unknown);
      this._parseOptionsEnv();
      this._parseOptionsImplied();
      operands = operands.concat(parsed.operands);
      unknown = parsed.unknown;
      this.args = operands.concat(unknown);
      if (operands && this._findCommand(operands[0])) {
        return this._dispatchSubcommand(operands[0], operands.slice(1), unknown);
      }
      if (this._getHelpCommand() && operands[0] === this._getHelpCommand().name()) {
        return this._dispatchHelpCommand(operands[1]);
      }
      if (this._defaultCommandName) {
        this._outputHelpIfRequested(unknown);
        return this._dispatchSubcommand(this._defaultCommandName, operands, unknown);
      }
      if (this.commands.length && this.args.length === 0 && !this._actionHandler && !this._defaultCommandName) {
        this.help({ error: true });
      }
      this._outputHelpIfRequested(parsed.unknown);
      this._checkForMissingMandatoryOptions();
      this._checkForConflictingOptions();
      const checkForUnknownOptions = () => {
        if (parsed.unknown.length > 0) {
          this.unknownOption(parsed.unknown[0]);
        }
      };
      const commandEvent = `command:${this.name()}`;
      if (this._actionHandler) {
        checkForUnknownOptions();
        this._processArguments();
        let promiseChain;
        promiseChain = this._chainOrCallHooks(promiseChain, "preAction");
        promiseChain = this._chainOrCall(promiseChain, () => this._actionHandler(this.processedArgs));
        if (this.parent) {
          promiseChain = this._chainOrCall(promiseChain, () => {
            this.parent.emit(commandEvent, operands, unknown);
          });
        }
        promiseChain = this._chainOrCallHooks(promiseChain, "postAction");
        return promiseChain;
      }
      if (this.parent && this.parent.listenerCount(commandEvent)) {
        checkForUnknownOptions();
        this._processArguments();
        this.parent.emit(commandEvent, operands, unknown);
      } else if (operands.length) {
        if (this._findCommand("*")) {
          return this._dispatchSubcommand("*", operands, unknown);
        }
        if (this.listenerCount("command:*")) {
          this.emit("command:*", operands, unknown);
        } else if (this.commands.length) {
          this.unknownCommand();
        } else {
          checkForUnknownOptions();
          this._processArguments();
        }
      } else if (this.commands.length) {
        checkForUnknownOptions();
        this.help({ error: true });
      } else {
        checkForUnknownOptions();
        this._processArguments();
      }
    }
    _findCommand(name) {
      if (!name)
        return;
      return this.commands.find((cmd) => cmd._name === name || cmd._aliases.includes(name));
    }
    _findOption(arg) {
      return this.options.find((option) => option.is(arg));
    }
    _checkForMissingMandatoryOptions() {
      this._getCommandAndAncestors().forEach((cmd) => {
        cmd.options.forEach((anOption) => {
          if (anOption.mandatory && cmd.getOptionValue(anOption.attributeName()) === undefined) {
            cmd.missingMandatoryOptionValue(anOption);
          }
        });
      });
    }
    _checkForConflictingLocalOptions() {
      const definedNonDefaultOptions = this.options.filter((option) => {
        const optionKey = option.attributeName();
        if (this.getOptionValue(optionKey) === undefined) {
          return false;
        }
        return this.getOptionValueSource(optionKey) !== "default";
      });
      const optionsWithConflicting = definedNonDefaultOptions.filter((option) => option.conflictsWith.length > 0);
      optionsWithConflicting.forEach((option) => {
        const conflictingAndDefined = definedNonDefaultOptions.find((defined) => option.conflictsWith.includes(defined.attributeName()));
        if (conflictingAndDefined) {
          this._conflictingOption(option, conflictingAndDefined);
        }
      });
    }
    _checkForConflictingOptions() {
      this._getCommandAndAncestors().forEach((cmd) => {
        cmd._checkForConflictingLocalOptions();
      });
    }
    parseOptions(argv) {
      const operands = [];
      const unknown = [];
      let dest = operands;
      const args = argv.slice();
      function maybeOption(arg) {
        return arg.length > 1 && arg[0] === "-";
      }
      let activeVariadicOption = null;
      while (args.length) {
        const arg = args.shift();
        if (arg === "--") {
          if (dest === unknown)
            dest.push(arg);
          dest.push(...args);
          break;
        }
        if (activeVariadicOption && !maybeOption(arg)) {
          this.emit(`option:${activeVariadicOption.name()}`, arg);
          continue;
        }
        activeVariadicOption = null;
        if (maybeOption(arg)) {
          const option = this._findOption(arg);
          if (option) {
            if (option.required) {
              const value = args.shift();
              if (value === undefined)
                this.optionMissingArgument(option);
              this.emit(`option:${option.name()}`, value);
            } else if (option.optional) {
              let value = null;
              if (args.length > 0 && !maybeOption(args[0])) {
                value = args.shift();
              }
              this.emit(`option:${option.name()}`, value);
            } else {
              this.emit(`option:${option.name()}`);
            }
            activeVariadicOption = option.variadic ? option : null;
            continue;
          }
        }
        if (arg.length > 2 && arg[0] === "-" && arg[1] !== "-") {
          const option = this._findOption(`-${arg[1]}`);
          if (option) {
            if (option.required || option.optional && this._combineFlagAndOptionalValue) {
              this.emit(`option:${option.name()}`, arg.slice(2));
            } else {
              this.emit(`option:${option.name()}`);
              args.unshift(`-${arg.slice(2)}`);
            }
            continue;
          }
        }
        if (/^--[^=]+=/.test(arg)) {
          const index = arg.indexOf("=");
          const option = this._findOption(arg.slice(0, index));
          if (option && (option.required || option.optional)) {
            this.emit(`option:${option.name()}`, arg.slice(index + 1));
            continue;
          }
        }
        if (maybeOption(arg)) {
          dest = unknown;
        }
        if ((this._enablePositionalOptions || this._passThroughOptions) && operands.length === 0 && unknown.length === 0) {
          if (this._findCommand(arg)) {
            operands.push(arg);
            if (args.length > 0)
              unknown.push(...args);
            break;
          } else if (this._getHelpCommand() && arg === this._getHelpCommand().name()) {
            operands.push(arg);
            if (args.length > 0)
              operands.push(...args);
            break;
          } else if (this._defaultCommandName) {
            unknown.push(arg);
            if (args.length > 0)
              unknown.push(...args);
            break;
          }
        }
        if (this._passThroughOptions) {
          dest.push(arg);
          if (args.length > 0)
            dest.push(...args);
          break;
        }
        dest.push(arg);
      }
      return { operands, unknown };
    }
    opts() {
      if (this._storeOptionsAsProperties) {
        const result = {};
        const len = this.options.length;
        for (let i = 0;i < len; i++) {
          const key = this.options[i].attributeName();
          result[key] = key === this._versionOptionName ? this._version : this[key];
        }
        return result;
      }
      return this._optionValues;
    }
    optsWithGlobals() {
      return this._getCommandAndAncestors().reduce((combinedOptions, cmd) => Object.assign(combinedOptions, cmd.opts()), {});
    }
    error(message, errorOptions) {
      this._outputConfiguration.outputError(`${message}
`, this._outputConfiguration.writeErr);
      if (typeof this._showHelpAfterError === "string") {
        this._outputConfiguration.writeErr(`${this._showHelpAfterError}
`);
      } else if (this._showHelpAfterError) {
        this._outputConfiguration.writeErr(`
`);
        this.outputHelp({ error: true });
      }
      const config = errorOptions || {};
      const exitCode = config.exitCode || 1;
      const code = config.code || "commander.error";
      this._exit(exitCode, code, message);
    }
    _parseOptionsEnv() {
      this.options.forEach((option) => {
        if (option.envVar && option.envVar in process2.env) {
          const optionKey = option.attributeName();
          if (this.getOptionValue(optionKey) === undefined || ["default", "config", "env"].includes(this.getOptionValueSource(optionKey))) {
            if (option.required || option.optional) {
              this.emit(`optionEnv:${option.name()}`, process2.env[option.envVar]);
            } else {
              this.emit(`optionEnv:${option.name()}`);
            }
          }
        }
      });
    }
    _parseOptionsImplied() {
      const dualHelper = new DualOptions(this.options);
      const hasCustomOptionValue = (optionKey) => {
        return this.getOptionValue(optionKey) !== undefined && !["default", "implied"].includes(this.getOptionValueSource(optionKey));
      };
      this.options.filter((option) => option.implied !== undefined && hasCustomOptionValue(option.attributeName()) && dualHelper.valueFromOption(this.getOptionValue(option.attributeName()), option)).forEach((option) => {
        Object.keys(option.implied).filter((impliedKey) => !hasCustomOptionValue(impliedKey)).forEach((impliedKey) => {
          this.setOptionValueWithSource(impliedKey, option.implied[impliedKey], "implied");
        });
      });
    }
    missingArgument(name) {
      const message = `error: missing required argument '${name}'`;
      this.error(message, { code: "commander.missingArgument" });
    }
    optionMissingArgument(option) {
      const message = `error: option '${option.flags}' argument missing`;
      this.error(message, { code: "commander.optionMissingArgument" });
    }
    missingMandatoryOptionValue(option) {
      const message = `error: required option '${option.flags}' not specified`;
      this.error(message, { code: "commander.missingMandatoryOptionValue" });
    }
    _conflictingOption(option, conflictingOption) {
      const findBestOptionFromValue = (option2) => {
        const optionKey = option2.attributeName();
        const optionValue = this.getOptionValue(optionKey);
        const negativeOption = this.options.find((target) => target.negate && optionKey === target.attributeName());
        const positiveOption = this.options.find((target) => !target.negate && optionKey === target.attributeName());
        if (negativeOption && (negativeOption.presetArg === undefined && optionValue === false || negativeOption.presetArg !== undefined && optionValue === negativeOption.presetArg)) {
          return negativeOption;
        }
        return positiveOption || option2;
      };
      const getErrorMessage = (option2) => {
        const bestOption = findBestOptionFromValue(option2);
        const optionKey = bestOption.attributeName();
        const source = this.getOptionValueSource(optionKey);
        if (source === "env") {
          return `environment variable '${bestOption.envVar}'`;
        }
        return `option '${bestOption.flags}'`;
      };
      const message = `error: ${getErrorMessage(option)} cannot be used with ${getErrorMessage(conflictingOption)}`;
      this.error(message, { code: "commander.conflictingOption" });
    }
    unknownOption(flag) {
      if (this._allowUnknownOption)
        return;
      let suggestion = "";
      if (flag.startsWith("--") && this._showSuggestionAfterError) {
        let candidateFlags = [];
        let command = this;
        do {
          const moreFlags = command.createHelp().visibleOptions(command).filter((option) => option.long).map((option) => option.long);
          candidateFlags = candidateFlags.concat(moreFlags);
          command = command.parent;
        } while (command && !command._enablePositionalOptions);
        suggestion = suggestSimilar(flag, candidateFlags);
      }
      const message = `error: unknown option '${flag}'${suggestion}`;
      this.error(message, { code: "commander.unknownOption" });
    }
    _excessArguments(receivedArgs) {
      if (this._allowExcessArguments)
        return;
      const expected = this.registeredArguments.length;
      const s = expected === 1 ? "" : "s";
      const forSubcommand = this.parent ? ` for '${this.name()}'` : "";
      const message = `error: too many arguments${forSubcommand}. Expected ${expected} argument${s} but got ${receivedArgs.length}.`;
      this.error(message, { code: "commander.excessArguments" });
    }
    unknownCommand() {
      const unknownName = this.args[0];
      let suggestion = "";
      if (this._showSuggestionAfterError) {
        const candidateNames = [];
        this.createHelp().visibleCommands(this).forEach((command) => {
          candidateNames.push(command.name());
          if (command.alias())
            candidateNames.push(command.alias());
        });
        suggestion = suggestSimilar(unknownName, candidateNames);
      }
      const message = `error: unknown command '${unknownName}'${suggestion}`;
      this.error(message, { code: "commander.unknownCommand" });
    }
    version(str, flags, description) {
      if (str === undefined)
        return this._version;
      this._version = str;
      flags = flags || "-V, --version";
      description = description || "output the version number";
      const versionOption = this.createOption(flags, description);
      this._versionOptionName = versionOption.attributeName();
      this._registerOption(versionOption);
      this.on("option:" + versionOption.name(), () => {
        this._outputConfiguration.writeOut(`${str}
`);
        this._exit(0, "commander.version", str);
      });
      return this;
    }
    description(str, argsDescription) {
      if (str === undefined && argsDescription === undefined)
        return this._description;
      this._description = str;
      if (argsDescription) {
        this._argsDescription = argsDescription;
      }
      return this;
    }
    summary(str) {
      if (str === undefined)
        return this._summary;
      this._summary = str;
      return this;
    }
    alias(alias) {
      if (alias === undefined)
        return this._aliases[0];
      let command = this;
      if (this.commands.length !== 0 && this.commands[this.commands.length - 1]._executableHandler) {
        command = this.commands[this.commands.length - 1];
      }
      if (alias === command._name)
        throw new Error("Command alias can't be the same as its name");
      const matchingCommand = this.parent?._findCommand(alias);
      if (matchingCommand) {
        const existingCmd = [matchingCommand.name()].concat(matchingCommand.aliases()).join("|");
        throw new Error(`cannot add alias '${alias}' to command '${this.name()}' as already have command '${existingCmd}'`);
      }
      command._aliases.push(alias);
      return this;
    }
    aliases(aliases) {
      if (aliases === undefined)
        return this._aliases;
      aliases.forEach((alias) => this.alias(alias));
      return this;
    }
    usage(str) {
      if (str === undefined) {
        if (this._usage)
          return this._usage;
        const args = this.registeredArguments.map((arg) => {
          return humanReadableArgName(arg);
        });
        return [].concat(this.options.length || this._helpOption !== null ? "[options]" : [], this.commands.length ? "[command]" : [], this.registeredArguments.length ? args : []).join(" ");
      }
      this._usage = str;
      return this;
    }
    name(str) {
      if (str === undefined)
        return this._name;
      this._name = str;
      return this;
    }
    nameFromFilename(filename) {
      this._name = path.basename(filename, path.extname(filename));
      return this;
    }
    executableDir(path2) {
      if (path2 === undefined)
        return this._executableDir;
      this._executableDir = path2;
      return this;
    }
    helpInformation(contextOptions) {
      const helper = this.createHelp();
      const context = this._getOutputContext(contextOptions);
      helper.prepareContext({
        error: context.error,
        helpWidth: context.helpWidth,
        outputHasColors: context.hasColors
      });
      const text = helper.formatHelp(this, helper);
      if (context.hasColors)
        return text;
      return this._outputConfiguration.stripColor(text);
    }
    _getOutputContext(contextOptions) {
      contextOptions = contextOptions || {};
      const error = !!contextOptions.error;
      let baseWrite;
      let hasColors;
      let helpWidth;
      if (error) {
        baseWrite = (str) => this._outputConfiguration.writeErr(str);
        hasColors = this._outputConfiguration.getErrHasColors();
        helpWidth = this._outputConfiguration.getErrHelpWidth();
      } else {
        baseWrite = (str) => this._outputConfiguration.writeOut(str);
        hasColors = this._outputConfiguration.getOutHasColors();
        helpWidth = this._outputConfiguration.getOutHelpWidth();
      }
      const write = (str) => {
        if (!hasColors)
          str = this._outputConfiguration.stripColor(str);
        return baseWrite(str);
      };
      return { error, write, hasColors, helpWidth };
    }
    outputHelp(contextOptions) {
      let deprecatedCallback;
      if (typeof contextOptions === "function") {
        deprecatedCallback = contextOptions;
        contextOptions = undefined;
      }
      const outputContext = this._getOutputContext(contextOptions);
      const eventContext = {
        error: outputContext.error,
        write: outputContext.write,
        command: this
      };
      this._getCommandAndAncestors().reverse().forEach((command) => command.emit("beforeAllHelp", eventContext));
      this.emit("beforeHelp", eventContext);
      let helpInformation = this.helpInformation({ error: outputContext.error });
      if (deprecatedCallback) {
        helpInformation = deprecatedCallback(helpInformation);
        if (typeof helpInformation !== "string" && !Buffer.isBuffer(helpInformation)) {
          throw new Error("outputHelp callback must return a string or a Buffer");
        }
      }
      outputContext.write(helpInformation);
      if (this._getHelpOption()?.long) {
        this.emit(this._getHelpOption().long);
      }
      this.emit("afterHelp", eventContext);
      this._getCommandAndAncestors().forEach((command) => command.emit("afterAllHelp", eventContext));
    }
    helpOption(flags, description) {
      if (typeof flags === "boolean") {
        if (flags) {
          this._helpOption = this._helpOption ?? undefined;
        } else {
          this._helpOption = null;
        }
        return this;
      }
      flags = flags ?? "-h, --help";
      description = description ?? "display help for command";
      this._helpOption = this.createOption(flags, description);
      return this;
    }
    _getHelpOption() {
      if (this._helpOption === undefined) {
        this.helpOption(undefined, undefined);
      }
      return this._helpOption;
    }
    addHelpOption(option) {
      this._helpOption = option;
      return this;
    }
    help(contextOptions) {
      this.outputHelp(contextOptions);
      let exitCode = Number(process2.exitCode ?? 0);
      if (exitCode === 0 && contextOptions && typeof contextOptions !== "function" && contextOptions.error) {
        exitCode = 1;
      }
      this._exit(exitCode, "commander.help", "(outputHelp)");
    }
    addHelpText(position, text) {
      const allowedValues = ["beforeAll", "before", "after", "afterAll"];
      if (!allowedValues.includes(position)) {
        throw new Error(`Unexpected value for position to addHelpText.
Expecting one of '${allowedValues.join("', '")}'`);
      }
      const helpEvent = `${position}Help`;
      this.on(helpEvent, (context) => {
        let helpStr;
        if (typeof text === "function") {
          helpStr = text({ error: context.error, command: context.command });
        } else {
          helpStr = text;
        }
        if (helpStr) {
          context.write(`${helpStr}
`);
        }
      });
      return this;
    }
    _outputHelpIfRequested(args) {
      const helpOption = this._getHelpOption();
      const helpRequested = helpOption && args.find((arg) => helpOption.is(arg));
      if (helpRequested) {
        this.outputHelp();
        this._exit(0, "commander.helpDisplayed", "(outputHelp)");
      }
    }
  }
  function incrementNodeInspectorPort(args) {
    return args.map((arg) => {
      if (!arg.startsWith("--inspect")) {
        return arg;
      }
      let debugOption;
      let debugHost = "127.0.0.1";
      let debugPort = "9229";
      let match;
      if ((match = arg.match(/^(--inspect(-brk)?)$/)) !== null) {
        debugOption = match[1];
      } else if ((match = arg.match(/^(--inspect(-brk|-port)?)=([^:]+)$/)) !== null) {
        debugOption = match[1];
        if (/^\d+$/.test(match[3])) {
          debugPort = match[3];
        } else {
          debugHost = match[3];
        }
      } else if ((match = arg.match(/^(--inspect(-brk|-port)?)=([^:]+):(\d+)$/)) !== null) {
        debugOption = match[1];
        debugHost = match[3];
        debugPort = match[4];
      }
      if (debugOption && debugPort !== "0") {
        return `${debugOption}=${debugHost}:${parseInt(debugPort) + 1}`;
      }
      return arg;
    });
  }
  function useColor() {
    if (process2.env.NO_COLOR || process2.env.FORCE_COLOR === "0" || process2.env.FORCE_COLOR === "false")
      return false;
    if (process2.env.FORCE_COLOR || process2.env.CLICOLOR_FORCE !== undefined)
      return true;
    return;
  }
  exports.Command = Command;
  exports.useColor = useColor;
});

// node_modules/commander/index.js
var require_commander = __commonJS((exports) => {
  var { Argument } = require_argument();
  var { Command } = require_command();
  var { CommanderError, InvalidArgumentError } = require_error();
  var { Help } = require_help();
  var { Option } = require_option();
  exports.program = new Command;
  exports.createCommand = (name) => new Command(name);
  exports.createOption = (flags, description) => new Option(flags, description);
  exports.createArgument = (name, description) => new Argument(name, description);
  exports.Command = Command;
  exports.Option = Option;
  exports.Argument = Argument;
  exports.Help = Help;
  exports.CommanderError = CommanderError;
  exports.InvalidArgumentError = InvalidArgumentError;
  exports.InvalidOptionArgumentError = InvalidArgumentError;
});

// node_modules/commander/esm.mjs
var import__ = __toESM(require_commander(), 1);
var {
  program,
  createCommand,
  createArgument,
  createOption,
  CommanderError,
  InvalidArgumentError,
  InvalidOptionArgumentError,
  Command,
  Argument,
  Option,
  Help
} = import__.default;

// src/domain/errors.ts
class AppError extends Error {
  code;
  exitCode;
  constructor(code, message, exitCode = 1) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.exitCode = exitCode;
  }
}

// src/domain/scouting.ts
var EARTH_RADIUS_MILES = 3958.7613;
function toRadians(deg) {
  return deg * Math.PI / 180;
}
function resolveEffectivePrice(input) {
  if (input.status === "for_sale" && input.listPrice !== null && input.listPrice > 0) {
    return { value: input.listPrice, source: "list_price" };
  }
  if (input.avm !== null && input.avm > 0) {
    return { value: input.avm, source: "avm" };
  }
  return null;
}
function haversineMiles(a, b) {
  if (a.lat === b.lat && a.lng === b.lng) {
    return 0;
  }
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}
function inRange(value, min, max) {
  if (min !== undefined && value < min) {
    return false;
  }
  if (max !== undefined && value > max) {
    return false;
  }
  return true;
}
function passesPrice(home, criteria) {
  if (criteria.minPrice === undefined && criteria.maxPrice === undefined) {
    return true;
  }
  if (home.price.effective === null) {
    return false;
  }
  return inRange(home.price.effective, criteria.minPrice, criteria.maxPrice);
}
function passesSqft(home, criteria) {
  if (criteria.minSqft === undefined && criteria.maxSqft === undefined) {
    return true;
  }
  if (home.sqft === null || home.sqft <= 0) {
    return false;
  }
  return inRange(home.sqft, criteria.minSqft, criteria.maxSqft);
}
function passesDistance(distanceMiles, criteria) {
  if (criteria.maxDistanceMiles === undefined) {
    return true;
  }
  if (distanceMiles === null) {
    return false;
  }
  return distanceMiles <= criteria.maxDistanceMiles;
}
function matchesCriteria(home, criteria) {
  return passesPrice(home, criteria) && passesSqft(home, criteria) && passesDistance(home.distanceMiles, criteria);
}
function sortAndLimitHomes(homes, limit) {
  if (limit <= 0) {
    return [];
  }
  const sorted = [...homes].sort((a, b) => {
    const distA = a.distanceMiles ?? Number.POSITIVE_INFINITY;
    const distB = b.distanceMiles ?? Number.POSITIVE_INFINITY;
    if (distA !== distB) {
      return distA - distB;
    }
    const priceA = a.price.effective ?? Number.POSITIVE_INFINITY;
    const priceB = b.price.effective ?? Number.POSITIVE_INFINITY;
    if (priceA !== priceB) {
      return priceA - priceB;
    }
    return a.id.localeCompare(b.id);
  });
  return sorted.slice(0, limit);
}

// node_modules/ky/distribution/errors/KyError.js
class KyError extends Error {
  name = "KyError";
  get isKyError() {
    return true;
  }
}

// node_modules/ky/distribution/errors/HTTPError.js
class HTTPError extends KyError {
  name = "HTTPError";
  response;
  request;
  options;
  data;
  constructor(response, request, options) {
    const code = response.status || response.status === 0 ? response.status : "";
    const title = response.statusText ?? "";
    const status = `${code} ${title}`.trim();
    const reason = status ? `status code ${status}` : "an unknown error";
    super(`Request failed with ${reason}: ${request.method} ${request.url}`);
    this.response = response;
    this.request = request;
    this.options = options;
  }
}

// node_modules/ky/distribution/errors/NetworkError.js
class NetworkError extends KyError {
  name = "NetworkError";
  request;
  constructor(request, options) {
    super(`Request failed due to a network error: ${request.method} ${request.url}`, options);
    this.request = request;
  }
}

// node_modules/ky/distribution/utils/is.js
var isObject = (value) => value !== null && typeof value === "object";
var isNonArrayObject = (value) => isObject(value) && !Array.isArray(value);
var isNonNegativeNumber = (value) => typeof value === "number" && value >= 0;
var objectToString = Object.prototype.toString;
var isError = (value) => value instanceof Error || objectToString.call(value) === "[object Error]";
var isRequest = (value) => value instanceof globalThis.Request || objectToString.call(value) === "[object Request]";
var isRequestInstance = (value) => {
  const globalRequest = globalThis.Request;
  if (value instanceof globalRequest) {
    return true;
  }
  if (!isObject(value)) {
    return false;
  }
  const requestPrototype = globalRequest.prototype;
  let prototype = Reflect.getPrototypeOf(value);
  while (prototype) {
    if (Object.prototype.isPrototypeOf.call(prototype, requestPrototype) && Object.getOwnPropertyDescriptor(prototype, Symbol.toStringTag)?.value === "Request") {
      return true;
    }
    prototype = Reflect.getPrototypeOf(prototype);
  }
  return false;
};
var isResponse = (value) => value instanceof globalThis.Response || objectToString.call(value) === "[object Response]";

// node_modules/ky/distribution/errors/NonError.js
class NonError extends Error {
  static wrap(value) {
    return isError(value) ? value : new NonError(value);
  }
  name = "NonError";
  value;
  constructor(value) {
    let message = "Non-error value was thrown";
    try {
      if (typeof value === "string") {
        message = value;
      } else if (isObject(value) && "message" in value && typeof value.message === "string") {
        message = value.message;
      }
    } catch {}
    super(message);
    this.value = value;
  }
}

// node_modules/ky/distribution/errors/ForceRetryError.js
class ForceRetryError extends KyError {
  name = "ForceRetryError";
  customDelay;
  code;
  customRequest;
  constructor(options) {
    if (options === null) {
      throw new TypeError("The `ky.retry()` options must be an object");
    }
    const delay = options?.delay;
    if (delay !== undefined && !isNonNegativeNumber(delay)) {
      throw new TypeError("The `ky.retry()` `delay` option must be a non-negative number or `Infinity`");
    }
    if (options?.code !== undefined && typeof options.code !== "string") {
      throw new TypeError("The `ky.retry()` `code` option must be a string");
    }
    if (options?.request !== undefined && !isRequest(options.request)) {
      throw new TypeError("The `ky.retry()` `request` option must be a `Request`");
    }
    const cause = options?.cause === undefined ? undefined : NonError.wrap(options.cause);
    super(options?.code === undefined ? "Forced retry" : `Forced retry: ${options.code}`, cause ? { cause } : undefined);
    this.customDelay = options?.delay;
    this.code = options?.code;
    this.customRequest = options?.request;
  }
}

// node_modules/ky/distribution/errors/SchemaValidationError.js
class SchemaValidationError extends Error {
  name = "SchemaValidationError";
  issues;
  constructor(issues) {
    super("Response schema validation failed");
    this.issues = issues;
  }
}

// node_modules/ky/distribution/errors/TimeoutError.js
class TimeoutError extends KyError {
  name = "TimeoutError";
  request;
  constructor(request) {
    super(`Request timed out: ${request.method} ${request.url}`);
    this.request = request;
  }
}

// node_modules/ky/distribution/core/constants.js
var supportsRequestStreams = (() => {
  if (typeof globalThis.ReadableStream !== "function" || typeof globalThis.Request !== "function") {
    return false;
  }
  let duplexAccessed = false;
  try {
    const hasContentType = new globalThis.Request("https://empty.invalid", {
      body: new globalThis.ReadableStream,
      method: "POST",
      get duplex() {
        duplexAccessed = true;
        return "half";
      }
    }).headers.has("Content-Type");
    const isBunOrDeno = "Bun" in globalThis || "Deno" in globalThis;
    return (duplexAccessed || isBunOrDeno) && !hasContentType;
  } catch {
    return false;
  }
})();
var supportsAbortController = typeof globalThis.AbortController === "function";
var supportsAbortSignal = typeof globalThis.AbortSignal === "function" && typeof globalThis.AbortSignal.any === "function";
var supportsResponseStreams = typeof globalThis.ReadableStream === "function";
var supportsFormData = typeof globalThis.FormData === "function";
var requestMethods = ["get", "post", "put", "patch", "head", "delete", "query"];
var validate = () => {
  return;
};
validate();
var responseTypes = {
  json: "application/json",
  text: "text/*",
  formData: "multipart/form-data",
  arrayBuffer: "*/*",
  blob: "*/*",
  bytes: "*/*"
};
var getSupportedResponseTypes = () => Object.keys(responseTypes).filter((type) => type !== "bytes" || typeof globalThis.Response?.prototype?.bytes === "function");
var maxSafeTimeout = 2147483647;
var usualFormBoundarySize = 40;
var stop = Symbol.for("ky.stop");

class RetryMarker {
  get isRetryMarker() {
    return true;
  }
  options;
  constructor(options) {
    this.options = options;
  }
}
var isRetryMarker = (value) => value instanceof RetryMarker || value?.isRetryMarker === true;
var retry = (options) => new RetryMarker(options);
var beforeRetryOptionKeys = ["onUploadProgress", "onDownloadProgress", "timeout", "fetch", "throwHttpErrors"];
var kyOptionKeys = {
  json: true,
  parseJson: true,
  stringifyJson: true,
  searchParams: true,
  baseUrl: true,
  prefix: true,
  retry: true,
  timeout: true,
  totalTimeout: true,
  maxResponseSize: true,
  hooks: true,
  throwHttpErrors: true,
  onDownloadProgress: true,
  onUploadProgress: true,
  fetch: true,
  context: true
};
var requestOptionsRegistry = {
  method: true,
  headers: true,
  body: true,
  mode: true,
  credentials: true,
  cache: true,
  redirect: true,
  referrer: true,
  referrerPolicy: true,
  integrity: true,
  keepalive: true,
  signal: true,
  window: true,
  duplex: true
};

// node_modules/ky/distribution/errors/ResponseSizeError.js
class ResponseSizeError extends KyError {
  name = "ResponseSizeError";
  request;
  maxResponseSize;
  constructor(request, maxResponseSize) {
    super(`Response body exceeded ${maxResponseSize} bytes: ${request.method} ${request.url}`);
    this.request = request;
    this.maxResponseSize = maxResponseSize;
  }
}

// node_modules/ky/distribution/utils/body.js
var encoder = new TextEncoder;
var responseSizeErrors = new WeakMap;
var nullBodyStatuses = new Set([101, 103, 204, 205, 304]);
var cancelBody = (value, keep) => {
  const body = value?.body;
  if (body && body !== keep?.body) {
    body.cancel().catch(() => {
      return;
    });
  }
};
var getContentLength = (headers) => Math.max(0, Number(headers.get("content-length")) || 0);
var getStringByteLength = (value) => encoder.encode(value).byteLength;
var normalizeLineBreaks = (value) => value.replaceAll(/\r\n|\r|\n/g, `\r
`);
var escapeFormDataName = (name) => name.replaceAll(`
`, "%0A").replaceAll("\r", "%0D").replaceAll('"', "%22");
var getBodySize = (body) => {
  if (!body) {
    return 0;
  }
  if (body instanceof FormData) {
    let size = 0;
    for (const [key, value] of body) {
      size += usualFormBoundarySize + 4;
      size += getStringByteLength(`Content-Disposition: form-data; name="${escapeFormDataName(normalizeLineBreaks(key))}"`);
      if (value instanceof Blob) {
        size += getStringByteLength(`; filename="${escapeFormDataName(value.name ?? "")}"`);
        size += getStringByteLength(`\r
Content-Type: ${value.type || "application/octet-stream"}`);
      }
      size += 4;
      size += typeof value === "string" ? getStringByteLength(normalizeLineBreaks(value)) : value.size;
      size += 2;
    }
    return size === 0 ? 0 : size + usualFormBoundarySize + 6;
  }
  if (body instanceof Blob) {
    return body.size;
  }
  if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) {
    return body.byteLength;
  }
  if (typeof body === "string") {
    return getStringByteLength(body);
  }
  if (body instanceof URLSearchParams) {
    return getStringByteLength(body.toString());
  }
  return 0;
};
var withProgress = (stream, totalBytes, onProgress) => {
  let previousChunk;
  let transferredBytes = 0;
  return stream.pipeThrough(new TransformStream({
    transform(currentChunk, controller) {
      controller.enqueue(currentChunk);
      if (previousChunk) {
        transferredBytes += previousChunk.byteLength;
        let percent = totalBytes === 0 ? 0 : transferredBytes / totalBytes;
        if (percent >= 1) {
          percent = 1 - Number.EPSILON;
        }
        const reportedTotalBytes = totalBytes === 0 ? 0 : Math.max(totalBytes, transferredBytes);
        onProgress?.({ percent, totalBytes: reportedTotalBytes, transferredBytes }, previousChunk);
      }
      previousChunk = currentChunk;
    },
    flush() {
      const finalChunk = previousChunk ?? new Uint8Array;
      transferredBytes += finalChunk.byteLength;
      onProgress?.({ percent: 1, totalBytes: transferredBytes, transferredBytes }, finalChunk);
    }
  }));
};
var copyResponseMetadata = (response, originalResponse, getError = originalResponse.body ? responseSizeErrors.get(originalResponse.body) : undefined) => {
  const nativeClone = response.clone.bind(response);
  if (response.body && getError) {
    responseSizeErrors.set(response.body, getError);
    for (const type of Object.keys(responseTypes)) {
      if (typeof response[type] !== "function") {
        continue;
      }
      const nativeMethod = response[type].bind(response);
      Object.defineProperty(response, type, {
        async value() {
          try {
            return await nativeMethod();
          } catch (error) {
            throw getError() ?? error;
          }
        },
        writable: true,
        configurable: true
      });
    }
  }
  Object.defineProperties(response, {
    url: { value: originalResponse.url },
    redirected: { value: originalResponse.redirected },
    type: { value: originalResponse.type },
    headers: { value: originalResponse.headers },
    clone: {
      value() {
        const clone = nativeClone();
        if (response.body && getError) {
          responseSizeErrors.set(response.body, getError);
        }
        return copyResponseMetadata(clone, response);
      },
      writable: true,
      configurable: true
    }
  });
  return response;
};
var wrappableBody = (response) => {
  const { body } = response;
  if (!body || response.bodyUsed || body.locked || nullBodyStatuses.has(response.status)) {
    return;
  }
  return body;
};
var limitResponseSize = (response, request, maxResponseSize) => {
  const originalBody = wrappableBody(response);
  if (!originalBody || maxResponseSize === Number.POSITIVE_INFINITY) {
    return response;
  }
  let transferredBytes = 0;
  let sizeError;
  const getOriginalSizeError = responseSizeErrors.get(originalBody);
  const body = originalBody.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      transferredBytes += chunk.byteLength;
      if (transferredBytes > maxResponseSize) {
        sizeError = new ResponseSizeError(request, maxResponseSize);
        throw sizeError;
      }
      controller.enqueue(chunk);
    }
  }));
  return copyResponseMetadata(new Response(body, response), response, () => sizeError ?? getOriginalSizeError?.());
};
var streamResponse = (response, onDownloadProgress) => {
  const originalBody = wrappableBody(response);
  if (!originalBody) {
    return response;
  }
  const contentEncoding = response.headers.get("content-encoding")?.toLowerCase();
  const isContentCoded = Boolean(contentEncoding) && contentEncoding !== "identity";
  const totalBytes = isContentCoded ? 0 : getContentLength(response.headers);
  const body = withProgress(originalBody, totalBytes, onDownloadProgress);
  return copyResponseMetadata(new Response(body, response), response);
};
var streamRequest = (request, onUploadProgress, originalBody) => {
  if (!request.body || request.bodyUsed || request.body.locked || request.keepalive || request.mode === "no-cors" || !isRequestInstance(request)) {
    return request;
  }
  const totalBytes = getBodySize(originalBody ?? request.body) || getContentLength(request.headers);
  return new Request(request, {
    duplex: "half",
    body: withProgress(request.body, totalBytes, onUploadProgress),
    headers: request.headers,
    referrer: request.referrer,
    referrerPolicy: request.referrerPolicy
  });
};

// node_modules/ky/distribution/utils/merge.js
var replaceSymbol = Symbol.for("ky.replaceOption");
var getReplaceState = (value) => isObject(value) && value[replaceSymbol] === true ? {
  isReplace: true,
  value: value.value
} : {
  isReplace: false,
  value
};
var validateAndMerge = (...sources) => {
  for (const source of sources) {
    if (source !== undefined && !isNonArrayObject(source)) {
      throw new TypeError("The `options` argument must be an object");
    }
  }
  return deepMerge({}, ...sources);
};
var mergeHeaders = (source1 = {}, source2 = {}) => {
  const result = new globalThis.Headers(source1);
  for (const [key, value] of Object.entries(toHeaderObject(source2))) {
    if (value === undefined) {
      result.delete(key);
    } else {
      result.set(key, value);
    }
  }
  return result;
};
var isPlainObject = (value) => {
  if (!isNonArrayObject(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};
var isMergeable = (value) => isPlainObject(value) || Array.isArray(value);
var cloneShallow = (value) => {
  if (value instanceof URLSearchParams) {
    const copy = new URLSearchParams(value);
    const deleted = value[deletedParametersSymbol];
    if (deleted) {
      copy[deletedParametersSymbol] = new Set(deleted);
    }
    return copy;
  }
  if (Array.isArray(value)) {
    return [...value];
  }
  if (isPlainObject(value)) {
    const copy = { ...value };
    return copy;
  }
  return value;
};
var cloneSearchParameters = (value) => Array.isArray(value) ? value.map((parameter) => cloneShallow(parameter)) : cloneShallow(value);
var cloneDeep = (value, seen = new WeakMap) => {
  if (!isMergeable(value)) {
    return value;
  }
  const existingCopy = seen.get(value);
  if (existingCopy) {
    return existingCopy;
  }
  if (Array.isArray(value)) {
    const copy2 = [];
    seen.set(value, copy2);
    for (const item of value) {
      copy2.push(cloneDeep(item, seen));
    }
    return copy2;
  }
  const copy = Object.getPrototypeOf(value) === null ? Object.create(null) : {};
  seen.set(value, copy);
  for (const key of Reflect.ownKeys(value)) {
    if (!Object.prototype.propertyIsEnumerable.call(value, key)) {
      continue;
    }
    Object.defineProperty(copy, key, {
      value: cloneDeep(value[key], seen),
      writable: true,
      enumerable: true,
      configurable: true
    });
  }
  return copy;
};
var toHeaderObject = (source) => {
  if (isPlainObject(source)) {
    return source;
  }
  const isHeadersInstance = source instanceof globalThis.Headers;
  const result = {};
  for (const [key, value] of new globalThis.Headers(source).entries()) {
    result[key] = isHeadersInstance && value === "undefined" ? undefined : value;
  }
  return result;
};
var mergeHeaderContainers = (source1, source2) => {
  const result = new Map;
  for (const [key, value] of [...Object.entries(toHeaderObject(source1)), ...Object.entries(toHeaderObject(source2))]) {
    result.set(key.toLowerCase(), value);
  }
  return Object.fromEntries(result);
};
function newHookValue(original, incoming, property) {
  if (Object.hasOwn(incoming, property) && incoming[property] === undefined) {
    return [];
  }
  const { isReplace, value } = getReplaceState(incoming[property]);
  if (value !== undefined && (!Array.isArray(value) || !value.every((hook) => typeof hook === "function"))) {
    throw new TypeError(`\`hooks.${property}\` must be an array of functions`);
  }
  const originalHooks = isReplace ? [] : original[property] ?? [];
  return [...originalHooks, ...value ?? []];
}
var mergeHooks = (original = {}, incoming = {}) => {
  if (!isNonArrayObject(incoming)) {
    throw new TypeError("The `hooks` option must be an object");
  }
  return {
    init: newHookValue(original, incoming, "init"),
    beforeRequest: newHookValue(original, incoming, "beforeRequest"),
    beforeRetry: newHookValue(original, incoming, "beforeRetry"),
    beforeError: newHookValue(original, incoming, "beforeError"),
    afterResponse: newHookValue(original, incoming, "afterResponse")
  };
};
var deletedParametersSymbol = Symbol("deletedParameters");
var resolveItemMarkers = (value, resolveItem) => {
  let resolved;
  for (const [key, item] of Object.entries(value)) {
    const replacement = resolveItem(item);
    if (replacement !== item) {
      resolved ??= Array.isArray(value) ? [...value] : { ...value };
      resolved[key] = replacement;
    }
  }
  return resolved ?? value;
};
var userDataOptions = new Set(["json", "context"]);
var resolveReplaceMarkers = (value, resolved) => {
  if (!isMergeable(value)) {
    return value;
  }
  if (resolved.has(value)) {
    return resolved.get(value);
  }
  resolved.set(value, value);
  const resolveItem = (item) => resolveReplaceMarkers(getReplaceState(item).value, resolved);
  const result = resolveItemMarkers(value, resolveItem);
  resolved.set(value, result);
  return result;
};
var appendSearchParameters = (target, source) => {
  const result = new URLSearchParams;
  const deleted = new Set;
  for (const input of [target, source]) {
    if (input instanceof URLSearchParams) {
      const inputDeleted = input[deletedParametersSymbol];
      if (inputDeleted) {
        for (const key of inputDeleted) {
          result.delete(key);
          deleted.add(key);
        }
      }
      for (const [key, value] of input.entries()) {
        result.append(key, value);
      }
    } else if (Array.isArray(input)) {
      for (const pair of input) {
        if (!Array.isArray(pair) || pair.length !== 2) {
          throw new TypeError("Array search parameters must be provided in [[key, value], ...] format");
        }
        const key = String(pair[0]);
        const { isReplace, value } = getReplaceState(pair[1]);
        if (isReplace) {
          result.delete(key);
        }
        result.append(key, String(value));
      }
    } else if (isObject(input)) {
      for (const [key, value] of Object.entries(input)) {
        const { isReplace, value: entry } = getReplaceState(value);
        if (entry === undefined || isReplace) {
          result.delete(key);
        }
        if (entry === undefined) {
          deleted.add(key);
        } else {
          result.append(key, String(entry));
        }
      }
    } else {
      const parameters = new URLSearchParams(input);
      for (const [key, value] of parameters.entries()) {
        result.append(key, value);
      }
    }
  }
  if (deleted.size > 0) {
    result[deletedParametersSymbol] = deleted;
  }
  return result;
};
var getRootOptionEntries = (options) => {
  const entries = Object.entries(options);
  for (const key of ["headers", "hooks"]) {
    if (!entries.some(([option]) => option === key) && Object.hasOwn(options, key)) {
      entries.push([key, options[key]]);
    }
  }
  return entries;
};
var deepMergeInternal = (isRoot, ...sources) => {
  let returnValue = {};
  let searchParameters;
  const signals = [];
  for (const source of sources) {
    if (Array.isArray(source)) {
      if (!Array.isArray(returnValue)) {
        returnValue = [];
      }
      returnValue = [...returnValue, ...source];
    } else if (isObject(source)) {
      const entries = isRoot ? getRootOptionEntries(source) : Object.entries(source);
      for (let [key, value] of entries) {
        const replaceState = getReplaceState(value);
        const { isReplace } = replaceState;
        value = replaceState.value;
        const isRootSignal = isRoot && key === "signal";
        if (isRootSignal && (isReplace || value === undefined)) {
          signals.length = 0;
        }
        if (isRootSignal && value instanceof globalThis.AbortSignal) {
          signals.push(value);
          continue;
        }
        if (isRoot && key === "headers" && value === null) {
          throw new TypeError("The `headers` option must not be `null`. Use `undefined` to clear it.");
        }
        if (isRoot && key === "hooks" && (isReplace || value !== undefined)) {
          returnValue.hooks = mergeHooks(isReplace ? {} : returnValue.hooks, value);
          continue;
        }
        if (isRoot && key === "headers" && (isReplace || isObject(value))) {
          returnValue.headers = mergeHeaderContainers(isReplace ? {} : returnValue.headers ?? {}, value);
          continue;
        }
        if (isRoot && key === "context") {
          if (value !== undefined && !isNonArrayObject(value)) {
            throw new TypeError("The `context` option must be an object");
          }
          const inheritedContext = value === undefined || isReplace ? undefined : returnValue.context;
          returnValue = {
            ...returnValue,
            context: { ...inheritedContext, ...value }
          };
          continue;
        }
        if (isRoot && key === "searchParams") {
          if (value === null) {
            throw new TypeError("The `searchParams` option must not be `null`. Use `undefined` to clear it.");
          }
          if (value === undefined) {
            searchParameters = undefined;
          } else if (isReplace || searchParameters === undefined) {
            searchParameters = cloneSearchParameters(value);
          } else {
            searchParameters = appendSearchParameters(searchParameters, value);
          }
          continue;
        }
        if (isRoot && key === "retry" && value !== undefined && typeof value !== "number" && !isNonArrayObject(value)) {
          throw new TypeError("`retry` must be a number or an object");
        }
        if (isRoot && key === "retry" && !isReplace) {
          if (isObject(value) && typeof returnValue[key] === "number") {
            returnValue = { ...returnValue, [key]: { limit: returnValue[key] } };
          } else if (typeof value === "number" && isObject(returnValue[key])) {
            value = { limit: value };
          }
        }
        if (isRoot && key === "retry" && isPlainObject(value) && (isReplace || !isMergeable(returnValue[key]))) {
          value = deepMergeInternal(false, {}, value);
        } else if (!isReplace && isMergeable(returnValue[key]) && isMergeable(value) && Array.isArray(returnValue[key]) === Array.isArray(value)) {
          value = deepMergeInternal(false, returnValue[key], value);
        }
        returnValue = { ...returnValue, [key]: value };
      }
    }
  }
  if (searchParameters !== undefined) {
    returnValue.searchParams = searchParameters;
  }
  if (signals.length > 0) {
    if (signals.length === 1) {
      returnValue.signal = signals[0];
    } else if (supportsAbortSignal) {
      returnValue.signal = AbortSignal.any(signals);
    } else {
      returnValue.signal = signals.at(-1);
    }
  }
  if (isRoot) {
    for (const [key, value] of Object.entries(returnValue)) {
      if (!userDataOptions.has(key)) {
        returnValue[key] = resolveReplaceMarkers(value, new Map);
      }
    }
  }
  return returnValue;
};
var deepMerge = (...sources) => deepMergeInternal(true, ...sources);

// node_modules/ky/distribution/utils/normalize.js
var normalizeRequestMethod = (input) => requestMethods.includes(input.toLowerCase()) ? input.toUpperCase() : input;
var caseInsensitiveMethods = new Set([...requestMethods, "options", "trace"]);
var normalizeRetryMethod = (method) => caseInsensitiveMethods.has(method.toLowerCase()) ? method.toLowerCase() : method;
var defaultRetryOptions = {
  limit: 2,
  methods: ["get", "put", "head", "delete", "options", "trace", "query"],
  statusCodes: [408, 413, 429, 500, 502, 503, 504],
  afterStatusCodes: [413, 429, 503],
  maxRetryAfter: Number.POSITIVE_INFINITY,
  backoffLimit: Number.POSITIVE_INFINITY,
  delay: (attemptCount) => 0.3 * 2 ** (attemptCount - 1) * 1000,
  jitter: undefined,
  retryOnTimeout: false
};
var normalizeRetryOptions = (retry2 = {}) => {
  if (typeof retry2 === "number") {
    retry2 = { limit: retry2 };
  }
  if (!isNonArrayObject(retry2)) {
    throw new TypeError("`retry` must be a number or an object");
  }
  const normalizedRetry = {
    ...defaultRetryOptions,
    ...Object.fromEntries(Object.entries(retry2).filter(([, value]) => value !== undefined))
  };
  if (!Number.isInteger(normalizedRetry.limit) || normalizedRetry.limit < 0) {
    throw new TypeError("`retry.limit` must be a finite, non-negative integer");
  }
  for (const key of ["methods", "statusCodes", "afterStatusCodes"]) {
    if (!Array.isArray(normalizedRetry[key])) {
      throw new Error(`retry.${key} must be an array`);
    }
  }
  for (const [key, isValid] of [
    ["methods", (value) => typeof value === "string"],
    ["statusCodes", Number.isInteger],
    ["afterStatusCodes", Number.isInteger]
  ]) {
    if (normalizedRetry[key].some((value) => !isValid(value))) {
      throw new TypeError(`\`retry.${key}\` must only contain ${key === "methods" ? "strings" : "numbers"}`);
    }
  }
  for (const key of ["maxRetryAfter", "backoffLimit"]) {
    if (!isNonNegativeNumber(normalizedRetry[key])) {
      throw new TypeError(`\`retry.${key}\` must be a non-negative number or \`Infinity\``);
    }
  }
  for (const key of ["delay", "shouldRetry"]) {
    if (normalizedRetry[key] !== undefined && typeof normalizedRetry[key] !== "function") {
      throw new TypeError(`\`retry.${key}\` must be a function`);
    }
  }
  if (normalizedRetry.jitter !== undefined && typeof normalizedRetry.jitter !== "boolean" && typeof normalizedRetry.jitter !== "function") {
    throw new TypeError("`retry.jitter` must be a boolean or a function");
  }
  if (typeof normalizedRetry.retryOnTimeout !== "boolean") {
    throw new TypeError("`retry.retryOnTimeout` must be a boolean");
  }
  normalizedRetry.methods = normalizedRetry.methods.map((method) => normalizeRetryMethod(method));
  normalizedRetry.statusCodes = [...normalizedRetry.statusCodes];
  normalizedRetry.afterStatusCodes = [...normalizedRetry.afterStatusCodes];
  return normalizedRetry;
};

// node_modules/ky/distribution/utils/timeout.js
async function timeout(request, init, abortController, options) {
  let timeoutId;
  let timedOut = false;
  try {
    return await new Promise((resolve, reject) => {
      timeoutId = setTimeout(() => {
        timedOut = true;
        abortController?.abort();
        reject(new TimeoutError(request));
      }, options.timeout);
      const { fetch: fetch2 } = options;
      fetch2(request, init).then((response) => {
        if (timedOut) {
          cancelBody(response);
          return;
        }
        resolve(response);
      }).catch(reject);
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

// node_modules/ky/distribution/utils/delay.js
async function delay(ms, { signal }) {
  return new Promise((resolve, reject) => {
    if (signal) {
      signal.throwIfAborted();
      signal.addEventListener("abort", abortHandler, { once: true });
    }
    function abortHandler() {
      clearTimeout(timeoutId);
      reject(signal.reason);
    }
    const timeoutId = setTimeout(() => {
      signal?.removeEventListener("abort", abortHandler);
      resolve();
    }, ms);
  });
}

// node_modules/ky/distribution/utils/options.js
var findUnknownOptions = (options) => {
  const unknownOptions = {};
  for (const key of Object.keys(options)) {
    if (!Object.hasOwn(requestOptionsRegistry, key) && !Object.hasOwn(kyOptionKeys, key)) {
      Object.defineProperty(unknownOptions, key, {
        value: options[key],
        writable: true,
        enumerable: true,
        configurable: true
      });
    }
  }
  return unknownOptions;
};
var hasSearchParameters = (search) => {
  if (search === undefined) {
    return false;
  }
  if (search === null) {
    throw new TypeError("The `searchParams` option must not be `null`. Use `undefined` to clear it.");
  }
  if (Array.isArray(search)) {
    return search.length > 0;
  }
  if (search instanceof URLSearchParams) {
    return search.size > 0 || Boolean(search[deletedParametersSymbol]?.size);
  }
  if (typeof search === "object") {
    return Object.keys(search).length > 0;
  }
  if (typeof search === "string") {
    return search.trim().length > 0;
  }
  return Boolean(search);
};

// node_modules/ky/distribution/utils/is-network-error.js
var errorMessages = new Set([
  "network error",
  "NetworkError when attempting to fetch resource.",
  "The Internet connection appears to be offline.",
  "Network request failed",
  "fetch failed",
  "terminated",
  " A network error occurred.",
  "Network connection lost"
]);
function isRawNetworkError(error) {
  if (!error || !isError(error) || error.name !== "TypeError" || typeof error.message !== "string") {
    return false;
  }
  const { message, stack } = error;
  if (message === "Load failed" || message.startsWith("Load failed (") && message.endsWith(")")) {
    return stack === undefined || "__sentry_captured__" in error;
  }
  if (message.startsWith("error sending request for url")) {
    return true;
  }
  if (message === "Failed to fetch" || message.startsWith("Failed to fetch (") && message.endsWith(")")) {
    return true;
  }
  return errorMessages.has(message);
}

// node_modules/ky/distribution/utils/type-guards.js
var isErrorType = (error, errorType) => error instanceof errorType || isKyError(error) && error.name === errorType.name;
function isKyError(error) {
  return error?.isKyError === true;
}
function isHTTPError(error) {
  return isErrorType(error, HTTPError);
}
function isNetworkError(error) {
  return isErrorType(error, NetworkError);
}
function isTimeoutError(error) {
  return isErrorType(error, TimeoutError);
}
function isForceRetryError(error) {
  return isErrorType(error, ForceRetryError);
}
function isResponseSizeError(error) {
  return isErrorType(error, ResponseSizeError);
}

// node_modules/ky/distribution/core/retry-timing.js
var timestampThresholdSeconds = 1e9;
var delayPattern = /^\d+$/;
var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var imfDatePattern = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), (\d{2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}) (\d{2}):(\d{2}):(\d{2}) GMT$/;
var rfc850DatePattern = /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\d{2})-(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-(\d{2}) (\d{2}):(\d{2}):(\d{2}) GMT$/;
var asctimeDatePattern = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{2}| \d) (\d{2}:\d{2}:\d{2}) (\d{4})$/;
var getRetryTimingHeader = (headers) => {
  for (const [name, allowTimestamp] of [
    ["Retry-After", false],
    ["RateLimit-Reset", true],
    ["X-RateLimit-Retry-After", false],
    ["X-RateLimit-Reset", true],
    ["X-Rate-Limit-Reset", true]
  ]) {
    const value = headers.get(name);
    if (value !== null) {
      return { value, allowTimestamp };
    }
  }
  return;
};
var createTimestamp = ({ year, month, day, hours, minutes, seconds }) => {
  const monthIndex = months.indexOf(month);
  const dayNumber = Number(day);
  const hoursNumber = Number(hours);
  const minutesNumber = Number(minutes);
  const secondsNumber = Number(seconds);
  if (monthIndex === -1 || hoursNumber > 23 || minutesNumber > 59 || secondsNumber > 60) {
    return;
  }
  const normalizedSeconds = Math.min(secondsNumber, 59);
  const date = new Date(Date.UTC(year, monthIndex, dayNumber, hoursNumber, minutesNumber, normalizedSeconds));
  date.setUTCFullYear(year);
  const timestamp = date.getTime();
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== monthIndex || date.getUTCDate() !== dayNumber || date.getUTCHours() !== hoursNumber || date.getUTCMinutes() !== minutesNumber || date.getUTCSeconds() !== normalizedSeconds) {
    return;
  }
  return secondsNumber === 60 ? timestamp + 1000 : timestamp;
};
var getCapture = (match, index) => match[index];
var parseDate = (value) => {
  const imfDate = imfDatePattern.exec(value);
  if (imfDate) {
    return createTimestamp({
      year: Number(getCapture(imfDate, 3)),
      month: getCapture(imfDate, 2),
      day: getCapture(imfDate, 1),
      hours: getCapture(imfDate, 4),
      minutes: getCapture(imfDate, 5),
      seconds: getCapture(imfDate, 6)
    });
  }
  const rfc850Date = rfc850DatePattern.exec(value);
  if (rfc850Date) {
    const now = new Date;
    const twoDigitYear = Number(getCapture(rfc850Date, 3));
    const currentCenturyYear = Math.floor(now.getUTCFullYear() / 100) * 100 + twoDigitYear;
    const fiftyYearsFromNow = Date.UTC(now.getUTCFullYear() + 50, now.getUTCMonth(), now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds(), now.getUTCMilliseconds());
    let timestamp;
    for (const year of [
      currentCenturyYear - 100,
      currentCenturyYear,
      currentCenturyYear + 100
    ]) {
      const candidateTimestamp = createTimestamp({
        year,
        month: getCapture(rfc850Date, 2),
        day: getCapture(rfc850Date, 1),
        hours: getCapture(rfc850Date, 4),
        minutes: getCapture(rfc850Date, 5),
        seconds: getCapture(rfc850Date, 6)
      });
      if (candidateTimestamp !== undefined && candidateTimestamp <= fiftyYearsFromNow) {
        timestamp = candidateTimestamp;
      }
    }
    return timestamp;
  }
  const asctimeDate = asctimeDatePattern.exec(value);
  if (asctimeDate) {
    const time = getCapture(asctimeDate, 4);
    const [hours, minutes, seconds] = time.split(":");
    return createTimestamp({
      year: Number(getCapture(asctimeDate, 5)),
      month: getCapture(asctimeDate, 2),
      day: getCapture(asctimeDate, 3).trim(),
      hours,
      minutes,
      seconds
    });
  }
  return;
};
var calculateRetryTimingDelay = ({ value, allowTimestamp }) => {
  if (delayPattern.test(value)) {
    let delay2 = Number(value) * 1000;
    if (allowTimestamp && Number(value) >= timestampThresholdSeconds) {
      delay2 -= Date.now();
    }
    return Math.max(0, delay2);
  }
  const timestamp = parseDate(value);
  if (timestamp === undefined) {
    return;
  }
  return Math.max(0, timestamp - Date.now());
};

// node_modules/ky/distribution/core/Ky.js
var maxErrorResponseBodySize = 10 * 1024 * 1024;
var prefixUrlRenamedErrorMessage = "The `prefixUrl` option has been renamed `prefix` in v2 and enhanced to allow slashes in input. See also the new `baseUrl` option for improved flexibility with standard URL resolution: https://github.com/sindresorhus/ky#baseurl";
var timedOut = Symbol("timedOut");
var getCurrentTime = () => globalThis.performance?.now() ?? Date.now();
var raceWithTimeout = async (promise, milliseconds, sourceSignal) => {
  const signal = sourceSignal ? AbortSignal.any([sourceSignal]) : undefined;
  let timeoutId;
  let abortListener;
  try {
    const abortPromise = new Promise((_resolve, reject) => {
      signal?.throwIfAborted();
      if (!signal) {
        return;
      }
      abortListener = () => {
        reject(signal.reason);
      };
      signal.addEventListener("abort", abortListener, { once: true });
    });
    const promises = [promise, abortPromise];
    if (milliseconds !== Number.POSITIVE_INFINITY) {
      promises.push(new Promise((resolve) => {
        timeoutId = setTimeout(() => {
          resolve(timedOut);
        }, milliseconds);
      }));
    }
    return await Promise.race(promises);
  } finally {
    clearTimeout(timeoutId);
    if (abortListener) {
      signal?.removeEventListener("abort", abortListener);
    }
    signal?.throwIfAborted();
  }
};
var cancelReturnedBody = (value) => {
  if (isResponse(value) || isRequest(value)) {
    cancelBody(value);
  }
};
var releaseWhenSettled = (operationPromise) => {
  operationPromise.then(cancelReturnedBody).catch(() => {
    return;
  });
};
var createTextDecoder = (contentType) => {
  const match = /;\s*charset\s*=\s*(?:"([^"]+)"|([^;,\s]+))/i.exec(contentType);
  const charset = match?.[1] ?? match?.[2];
  if (charset) {
    try {
      return new TextDecoder(charset);
    } catch {}
  }
  return new TextDecoder;
};
var isJsonContentType = (contentType) => {
  const mimeType = (contentType.split(";", 1)[0] ?? "").trim().toLowerCase();
  if (!mimeType.endsWith("json")) {
    return false;
  }
  const separator = mimeType.at(-5);
  if (separator === "/") {
    return true;
  }
  if (separator !== "." && separator !== "+" && separator !== "-") {
    return false;
  }
  return mimeType.includes("/");
};
var readResponseText = async (response, milliseconds, signal) => {
  const { body } = response;
  if (!body) {
    try {
      return await raceWithTimeout(response.text(), milliseconds, signal);
    } catch {
      signal?.throwIfAborted();
      return;
    }
  }
  let reader;
  try {
    reader = body.getReader();
  } catch {
    return;
  }
  const contentType = response.headers.get("content-type") ?? "";
  const decoder = isJsonContentType(contentType) ? new TextDecoder : createTextDecoder(contentType);
  const chunks = [];
  let totalBytes = 0;
  const readAll = (async () => {
    try {
      for (;; ) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        totalBytes += value.byteLength;
        if (totalBytes > maxErrorResponseBodySize) {
          return;
        }
        chunks.push(decoder.decode(value, { stream: true }));
      }
    } catch (error) {
      if (isResponseSizeError(error)) {
        throw error;
      }
      return;
    }
    chunks.push(decoder.decode());
    return chunks.join("");
  })();
  try {
    return await raceWithTimeout(readAll, milliseconds, signal);
  } finally {
    reader.cancel().catch(() => {
      return;
    });
  }
};
var invalidSchemaMessage = "The `schema` argument must follow the Standard Schema specification";
var missingResponseMessage = "The request resolved without a response, so there is no body to read." + " This happens when a `beforeRetry` hook returns `ky.stop`. Throw from the hook instead of returning `ky.stop`.";
var validateTimeoutOption = (value, name) => {
  if (value === false) {
    return;
  }
  if (!isNonNegativeNumber(value)) {
    throw new TypeError(`The \`${name}\` option must be a non-negative number or \`false\``);
  }
  if (value > maxSafeTimeout) {
    throw new RangeError(`The \`${name}\` option cannot be greater than ${maxSafeTimeout}`);
  }
};
var withAttemptDefaults = ({ throwHttpErrors = true, timeout: timeout2 = 1e4, fetch: fetch2 = globalThis.fetch.bind(globalThis) }) => ({ throwHttpErrors, timeout: timeout2, fetch: fetch2 });
var validateCallbackOptions = (options) => {
  for (const key of ["parseJson", "stringifyJson", "fetch", "onDownloadProgress", "onUploadProgress"]) {
    if (options[key] !== undefined && typeof options[key] !== "function") {
      throw new TypeError(`The \`${key}\` option must be a function`);
    }
  }
  const { throwHttpErrors } = options;
  if (typeof throwHttpErrors !== "boolean" && typeof throwHttpErrors !== "function") {
    throw new TypeError("The `throwHttpErrors` option must be a boolean or a function");
  }
};
var leadingC0ControlOrSpacePattern = /^[\0-\u0020]+/g;
var asciiTabOrNewLinePattern = /[\t\n\r]/g;
var schemePattern = /^[a-z][\d+.a-z-]*:/i;
var malformedHttpProtocolPattern = /^https?:(?!\/\/)/i;
var isAbsoluteInput = (input) => schemePattern.test(input);
var normalizeInputForProtocolCheck = (input) => input.replaceAll(leadingC0ControlOrSpacePattern, "").replaceAll(asciiTabOrNewLinePattern, "");
var resolveInput = (input, prefix, baseUrl) => {
  if (typeof input !== "string") {
    return input;
  }
  if (prefix) {
    const normalizedPrefix = prefix.replace(/\/+$/, "");
    const normalizedInput = input.replace(/^\/+/, "");
    input = `${normalizedPrefix}/${normalizedInput}`;
  }
  if (baseUrl) {
    const normalizedInput = normalizeInputForProtocolCheck(input);
    if (malformedHttpProtocolPattern.test(normalizedInput)) {
      throw new TypeError("`input` url protocol must be followed by `//` when using `baseUrl`");
    }
    if (!isAbsoluteInput(normalizedInput)) {
      return new URL(input, new Request(baseUrl).url);
    }
  }
  return input;
};
var deleteSearchParameter = (url, key) => {
  if (url.searchParams.has(key)) {
    url.searchParams.delete(key);
  }
};
var applySearchParameters = (url, searchParameters) => {
  const deleted = searchParameters?.[deletedParametersSymbol];
  if (deleted) {
    for (const key of deleted) {
      deleteSearchParameter(url, key);
    }
  }
  if (typeof searchParameters === "string") {
    const stringSearchParameters = searchParameters.replace(/^\?/, "");
    if (stringSearchParameters !== "") {
      url.search = url.search ? `${url.search}&${stringSearchParameters}` : `?${stringSearchParameters}`;
    }
  } else if (isNonArrayObject(searchParameters) && !(searchParameters instanceof URLSearchParams)) {
    for (const [key, value] of Object.entries(searchParameters)) {
      if (value === undefined) {
        deleteSearchParameter(url, key);
      } else {
        url.searchParams.append(key, value);
      }
    }
  } else {
    for (const [key, value] of new URLSearchParams(searchParameters)) {
      url.searchParams.append(key, value);
    }
  }
};
function cloneInitHookOptions(options) {
  const clonedOptions = {
    ...options,
    headers: mergeHeaderContainers({}, options.headers ?? {}),
    context: { ...options.context },
    json: cloneDeep(options.json),
    searchParams: cloneSearchParameters(options.searchParams),
    retry: cloneDeep(options.retry)
  };
  return clonedOptions;
}
var validateJsonWithSchema = async (jsonValue, schema) => {
  const standardSchema = isObject(schema) || typeof schema === "function" ? schema["~standard"] : undefined;
  if (!isObject(standardSchema) || typeof standardSchema.validate !== "function") {
    throw new TypeError(invalidSchemaMessage);
  }
  const validationResult = await standardSchema.validate(jsonValue);
  if (validationResult.issues) {
    throw new SchemaValidationError(validationResult.issues);
  }
  return validationResult.value;
};

class Ky {
  static create(input, options) {
    const initHooks = options.hooks?.init ?? [];
    const initHookOptions = initHooks.length > 0 ? cloneInitHookOptions(options) : options;
    for (const hook of initHooks) {
      hook(initHookOptions);
    }
    const ky = new Ky(input, initHookOptions);
    const result = (async () => {
      let response;
      try {
        response = await ky.#run();
        return response;
      } catch (error) {
        return await ky.#throwProcessedError(error);
      } finally {
        const originalRequest = ky.#originalRequest;
        cancelBody(originalRequest, response);
        if (originalRequest && ky.request !== originalRequest) {
          cancelBody(ky.request, response);
        }
      }
    })();
    for (const type of getSupportedResponseTypes()) {
      const mimeType = responseTypes[type];
      result[type] = async (schema) => {
        if (ky.request !== ky.#originalRequest) {
          ky.request.headers.set("accept", ky.request.headers.get("accept") || mimeType);
        }
        const response = await result;
        if (response === undefined) {
          throw new TypeError(missingResponseMessage);
        }
        if (type !== "json") {
          return ky.#raceBodyRead(async () => response[type](), response);
        }
        const text = await ky.#raceBodyRead(async () => response.text(), response);
        const request = ky.#getResponseRequest(response);
        let parsedResult;
        try {
          parsedResult = await ky.#raceWithTimeout(async () => {
            const jsonValue = text === "" && schema !== undefined && !ky.#options.parseJson ? undefined : await ky.#parseJson(text, request, response);
            if (schema === undefined) {
              return jsonValue;
            }
            return await validateJsonWithSchema(jsonValue, schema);
          });
        } catch (error) {
          if (ky.#userProvidedAbortSignal?.aborted) {
            await ky.#throwProcessedError(ky.#userProvidedAbortSignal.reason, request);
          }
          throw error;
        }
        if (parsedResult === timedOut) {
          await ky.#throwProcessedError(new TimeoutError(request), request);
        }
        return parsedResult;
      };
    }
    return result;
  }
  request;
  #abortController;
  #retryCount = 0;
  #retryLimit;
  #options;
  #requestInput;
  #originalRequest;
  #requestBodyCanBeCancelled = false;
  #userProvidedAbortSignal;
  #beforeRetryHookError;
  #deadline;
  #hookResponses = new WeakSet;
  #responseRequests = new WeakMap;
  #decoratedResponses = new WeakSet;
  constructor(input, options = {}) {
    if (typeof input !== "string" && !(input instanceof URL || isRequestInstance(input))) {
      throw new TypeError("`input` must be a string, URL, or Request");
    }
    const { maxResponseSize = Number.POSITIVE_INFINITY, totalTimeout = false } = options;
    if (Object.hasOwn(options, "prefixUrl")) {
      throw new Error(prefixUrlRenamedErrorMessage);
    }
    for (const key of ["headers", "method", "prefix", "baseUrl", "referrer", "referrerPolicy"]) {
      if (options[key] === null) {
        throw new TypeError(`The \`${key}\` option must not be \`null\`. Use \`undefined\` to clear it.`);
      }
    }
    if (options.context !== undefined && !isNonArrayObject(options.context)) {
      throw new TypeError("The `context` option must be an object");
    }
    this.#options = {
      ...options,
      headers: mergeHeaders(input.headers, options.headers),
      hooks: mergeHooks({}, options.hooks),
      method: normalizeRequestMethod(options.method ?? input.method ?? "GET"),
      referrer: options.referrer ?? input.referrer,
      referrerPolicy: options.referrerPolicy ?? input.referrerPolicy,
      prefix: String(options.prefix || ""),
      retry: normalizeRetryOptions(options.retry),
      ...withAttemptDefaults(options),
      totalTimeout,
      maxResponseSize,
      context: options.context ?? {}
    };
    validateCallbackOptions(this.#options);
    validateTimeoutOption(this.#options.timeout, "timeout");
    validateTimeoutOption(totalTimeout, "totalTimeout");
    this.#retryLimit = this.#options.retry.limit;
    if (maxResponseSize !== Number.POSITIVE_INFINITY && (!Number.isSafeInteger(maxResponseSize) || maxResponseSize < 0)) {
      throw new TypeError("The `maxResponseSize` option must be a non-negative safe integer or Infinity");
    }
    this.#requestInput = isRequestInstance(input) ? input : undefined;
    input = resolveInput(input, this.#options.prefix, this.#options.baseUrl);
    if (supportsAbortController && supportsAbortSignal) {
      this.#userProvidedAbortSignal = this.#options.signal ?? this.#requestInput?.signal;
      this.#abortController = new globalThis.AbortController;
      this.#options.signal = this.#createManagedSignal();
    }
    if (supportsRequestStreams) {
      this.#options.duplex = "half";
    }
    const userProvidedContentType = options.headers !== undefined && mergeHeaders({}, options.headers).has("content-type");
    if (this.#options.json !== undefined) {
      this.#options.body = this.#options.stringifyJson?.(this.#options.json) ?? JSON.stringify(this.#options.json);
      if (!userProvidedContentType) {
        this.#options.headers.set("content-type", "application/json");
      }
    }
    if (isRequestInstance(input) && (supportsFormData && this.#options.body instanceof globalThis.FormData || this.#options.body instanceof URLSearchParams) && !userProvidedContentType) {
      this.#options.headers.delete("content-type");
    }
    this.request = new globalThis.Request(input, this.#options);
    this.#requestBodyCanBeCancelled = typeof globalThis.ReadableStream === "function" && this.#options.body instanceof globalThis.ReadableStream;
    const { searchParams } = this.#options;
    if (hasSearchParameters(searchParams)) {
      const url = new URL(this.request.url);
      applySearchParameters(url, searchParams);
      if (url.href !== this.request.url) {
        const { body: inheritedBody, cache, credentials, integrity, keepalive, mode, redirect, referrer, referrerPolicy } = this.request;
        const canUseInheritedBody = supportsRequestStreams && !keepalive && mode !== "no-cors";
        this.request = new globalThis.Request(url, {
          ...this.#options,
          cache,
          credentials,
          integrity,
          keepalive,
          mode,
          redirect,
          referrer,
          referrerPolicy,
          body: this.#options.body ?? (canUseInheritedBody ? inheritedBody : undefined)
        });
      }
    }
    this.#deadline = typeof totalTimeout === "number" ? getCurrentTime() + totalTimeout : Number.POSITIVE_INFINITY;
  }
  async#run() {
    await Promise.resolve();
    const beforeRequestResponse = await this.#runBeforeRequestHooks();
    if (beforeRequestResponse !== undefined) {
      this.#retryLimit = normalizeRetryOptions(this.#options.retry).limit;
    }
    let response = beforeRequestResponse ?? await this.#retry();
    for (;; ) {
      if (response === undefined) {
        return;
      }
      const responseFromHook = this.#hookResponses.has(response);
      try {
        response = await this.#runAfterResponseHooks(response);
      } catch (error) {
        if (!isForceRetryError(error)) {
          throw error;
        }
        response = await this.#retryFromError(error);
        continue;
      }
      if (response.ok || response.type === "opaque" || !this.#shouldThrowHttpErrors(response)) {
        break;
      }
      const httpError = new HTTPError(response, this.#getResponseRequest(response), this.#getNormalizedOptions());
      httpError.data = await this.#getResponseData(response);
      this.#throwIfAbortedByUser();
      this.#throwIfTotalTimeoutExhausted();
      if (responseFromHook) {
        throw httpError;
      }
      response = await this.#retryFromError(httpError);
    }
    this.#decorateResponse(response);
    if (this.#options.onDownloadProgress) {
      if (!supportsResponseStreams) {
        throw new Error("Streams are not supported in your environment. `ReadableStream` is missing.");
      }
      const progressResponse = streamResponse(response, this.#options.onDownloadProgress);
      this.#setResponseRequest(progressResponse, this.#getResponseRequest(response));
      return this.#decorateResponse(progressResponse);
    }
    return response;
  }
  #calculateDelay(retry2, error) {
    const retryDelay = retry2.delay(this.#retryCount + 1);
    if (!isNonNegativeNumber(retryDelay)) {
      throw new TypeError("`retry.delay` must return a non-negative number or `Infinity`", { cause: error });
    }
    let jitteredDelay = retryDelay;
    if (retry2.jitter === true) {
      jitteredDelay = Math.random() * retryDelay;
    } else if (typeof retry2.jitter === "function") {
      jitteredDelay = retry2.jitter(retryDelay);
      if (!Number.isFinite(jitteredDelay) || jitteredDelay < 0) {
        jitteredDelay = retryDelay;
      }
    }
    return Math.min(retry2.backoffLimit, jitteredDelay);
  }
  async#calculateRetryDelay(error) {
    const retry2 = normalizeRetryOptions(this.#options.retry);
    if (this.#retryCount >= Math.min(retry2.limit, this.#retryLimit)) {
      throw error;
    }
    const errorObject = NonError.wrap(error);
    if (isForceRetryError(errorObject)) {
      return errorObject.customDelay ?? this.#calculateDelay(retry2, error);
    }
    if (!retry2.methods.includes(normalizeRetryMethod(this.request.method))) {
      throw error;
    }
    let shouldRetryOverride = false;
    const { shouldRetry } = retry2;
    if (shouldRetry !== undefined) {
      const result = await this.#raceWithTimeout(async () => shouldRetry({ error: errorObject, retryCount: this.#retryCount + 1 }));
      this.#throwIfAbortedByUser();
      if (result === timedOut) {
        throw new TimeoutError(this.#sentRequest);
      }
      if (result === false) {
        throw error;
      }
      shouldRetryOverride = result === true;
    }
    if (isTimeoutError(error)) {
      if (!shouldRetryOverride && !retry2.retryOnTimeout) {
        throw error;
      }
    } else if (isHTTPError(error)) {
      if (!shouldRetryOverride && !retry2.statusCodes.includes(error.response.status)) {
        throw error;
      }
      const retryTimingHeader = getRetryTimingHeader(error.response.headers);
      if (retryTimingHeader && retry2.afterStatusCodes.includes(error.response.status)) {
        const after = calculateRetryTimingDelay(retryTimingHeader);
        if (after === undefined) {
          return this.#calculateDelay(retry2, error);
        }
        return Math.min(retry2.maxRetryAfter, after);
      }
      if (!shouldRetryOverride && error.response.status === 413) {
        throw error;
      }
    } else if (!shouldRetryOverride && !isNetworkError(error)) {
      throw error;
    }
    return this.#calculateDelay(retry2, error);
  }
  #decorateResponse(response) {
    if (!this.#options.parseJson || this.#decoratedResponses.has(response)) {
      return response;
    }
    this.#decoratedResponses.add(response);
    const request = this.#getResponseRequest(response);
    response.json = async () => this.#parseJson(await response.text(), request, response);
    const nativeClone = response.clone.bind(response);
    response.clone = () => this.#decorateResponse(this.#setResponseRequest(nativeClone(), request));
    return response;
  }
  async#throwProcessedError(error, request = this.#sentRequest) {
    if (!isError(error)) {
      throw error;
    }
    if (this.#beforeRetryHookError === error) {
      throw error;
    }
    let processedError = error;
    for (const hook of this.#options.hooks.beforeError) {
      const hookResult = await hook({
        request,
        options: this.#getNormalizedOptions(),
        error: processedError,
        retryCount: this.#retryCount
      });
      if (isError(hookResult)) {
        processedError = hookResult;
      }
    }
    throw processedError;
  }
  async#getResponseData(response) {
    const request = this.#getResponseRequest(response);
    const throwIfTotalTimeoutReached = ({ fromTotalTimeout }) => {
      if (fromTotalTimeout) {
        throw new TimeoutError(request);
      }
      this.#throwIfTotalTimeoutExhausted(request);
    };
    const readTimeout = this.#getErrorDataTimeout(request);
    const text = await readResponseText(response, readTimeout.milliseconds, this.#userProvidedAbortSignal);
    if (text === timedOut) {
      throwIfTotalTimeoutReached(readTimeout);
      return;
    }
    if (!text) {
      return;
    }
    if (!isJsonContentType(response.headers.get("content-type") ?? "")) {
      return text;
    }
    const parseTimeout = this.#getErrorDataTimeout(request);
    const data = await raceWithTimeout(Promise.resolve().then(() => this.#parseJson(text, request, response)), parseTimeout.milliseconds, this.#userProvidedAbortSignal).catch(() => {
      this.#throwIfAbortedByUser();
      return;
    });
    if (data === timedOut) {
      throwIfTotalTimeoutReached(parseTimeout);
      return;
    }
    return data;
  }
  #getErrorDataTimeout(request) {
    const errorDataTimeout = this.#options.timeout === false ? 1e4 : this.#options.timeout;
    const remainingTotal = this.#getRemainingTotalTimeout();
    if (remainingTotal === 0) {
      throw new TimeoutError(request);
    }
    return {
      milliseconds: Math.min(errorDataTimeout, remainingTotal),
      fromTotalTimeout: remainingTotal <= errorDataTimeout
    };
  }
  #getEffectiveTimeout() {
    const remainingTotal = this.#getRemainingTotalTimeout();
    if (remainingTotal === 0) {
      throw new TimeoutError(this.#sentRequest);
    }
    const effectiveTimeout = Math.min(this.#options.timeout === false ? Number.POSITIVE_INFINITY : this.#options.timeout, remainingTotal);
    return effectiveTimeout === Number.POSITIVE_INFINITY ? undefined : effectiveTimeout;
  }
  async#raceBodyRead(createBodyPromise, response) {
    const failedRequest = this.#getResponseRequest(response);
    let timeoutMilliseconds;
    try {
      timeoutMilliseconds = this.#getEffectiveTimeout();
    } catch (error) {
      await this.#throwProcessedError(error, failedRequest);
    }
    let result;
    try {
      result = await this.#raceWithTimeout(createBodyPromise, timeoutMilliseconds);
    } catch (error) {
      if (this.#userProvidedAbortSignal?.aborted) {
        await this.#throwProcessedError(this.#userProvidedAbortSignal.reason, failedRequest);
      }
      if (this.#getRemainingTotalTimeout() !== 0) {
        const bodyError = isRawNetworkError(error) ? new NetworkError(failedRequest, { cause: error }) : error;
        await this.#throwProcessedError(bodyError, failedRequest);
      }
      result = timedOut;
    }
    if (this.#userProvidedAbortSignal?.aborted) {
      await this.#throwProcessedError(this.#userProvidedAbortSignal.reason, failedRequest);
    }
    if (result === timedOut || this.#getRemainingTotalTimeout() === 0) {
      this.#abortController?.abort();
      await this.#throwProcessedError(new TimeoutError(failedRequest), failedRequest);
    }
    return result;
  }
  async#raceWithTimeout(operation, milliseconds = this.#getRemainingTotalTimeout()) {
    const abortSignal = this.#userProvidedAbortSignal;
    abortSignal?.throwIfAborted();
    if (this.#getRemainingTotalTimeout() === 0) {
      this.#abortController?.abort();
      return timedOut;
    }
    let operationPromise;
    try {
      operationPromise = operation();
      const result = await raceWithTimeout(operationPromise, milliseconds, abortSignal);
      if (result === timedOut || this.#getRemainingTotalTimeout() === 0) {
        this.#abortController?.abort();
        if (result === timedOut) {
          releaseWhenSettled(operationPromise);
        } else {
          cancelReturnedBody(result);
        }
        return timedOut;
      }
      return result;
    } catch (error) {
      if (abortSignal?.aborted) {
        if (operationPromise) {
          releaseWhenSettled(operationPromise);
        }
        abortSignal.throwIfAborted();
      }
      if (this.#getRemainingTotalTimeout() === 0) {
        this.#abortController?.abort();
        return timedOut;
      }
      throw error;
    }
  }
  #parseJson(text, request, response) {
    const { parseJson } = this.#options;
    return parseJson ? parseJson(text, { request, response }) : JSON.parse(text);
  }
  #createManagedSignal() {
    return this.#userProvidedAbortSignal ? AbortSignal.any([this.#userProvidedAbortSignal, this.#abortController.signal]) : this.#abortController.signal;
  }
  #shouldThrowHttpErrors(response) {
    const { throwHttpErrors } = this.#options;
    try {
      const shouldThrow = typeof throwHttpErrors === "function" ? throwHttpErrors(response.status) : throwHttpErrors;
      this.#throwIfAbortedByUser();
      this.#throwIfTotalTimeoutExhausted(this.#getResponseRequest(response));
      return shouldThrow;
    } catch (error) {
      cancelBody(response);
      throw error;
    }
  }
  get #sentRequest() {
    return this.#originalRequest ?? this.request;
  }
  #throwIfTotalTimeoutExhausted(request = this.#sentRequest) {
    if (this.#getRemainingTotalTimeout() === 0) {
      throw new TimeoutError(request);
    }
  }
  async#runBeforeRequestHooks() {
    for (const hook of this.#options.hooks.beforeRequest) {
      const result = await this.#raceWithTimeout(async () => hook({
        request: this.request,
        options: this.#getNormalizedOptions(),
        retryCount: 0
      }));
      if (result === timedOut) {
        throw new TimeoutError(this.#sentRequest);
      }
      if (isRequest(result)) {
        this.#assignRequest(this.#withManagedSignal(result));
      } else if (isResponse(result)) {
        this.#hookResponses.add(result);
        return result;
      }
    }
    return;
  }
  async#runAfterResponseHooks(response) {
    const responseRequest = this.#getResponseRequest(response);
    response = this.#limitResponseSize(response);
    for (const hook of this.#options.hooks.afterResponse) {
      const hookResponse = this.#setResponseRequest(response.clone(), responseRequest);
      this.#decorateResponse(hookResponse);
      let modifiedResponse;
      try {
        modifiedResponse = await this.#raceWithTimeout(async () => hook({
          request: this.request,
          options: this.#getNormalizedOptions(),
          response: hookResponse,
          retryCount: this.#retryCount
        }));
        if (modifiedResponse === timedOut) {
          throw new TimeoutError(this.#sentRequest);
        }
        if (isRetryMarker(modifiedResponse)) {
          throw new ForceRetryError(modifiedResponse.options);
        }
      } catch (error) {
        cancelBody(hookResponse);
        cancelBody(response);
        throw error;
      }
      const nextResponse = isResponse(modifiedResponse) ? this.#setResponseRequest(modifiedResponse, responseRequest) : response;
      cancelBody(hookResponse, nextResponse);
      cancelBody(response, nextResponse);
      if (nextResponse !== response) {
        response = this.#limitResponseSize(nextResponse);
      }
    }
    return response;
  }
  async#retry() {
    try {
      return await this.#fetch();
    } catch (error) {
      return this.#retryFromError(error);
    }
  }
  async#retryFromError(error) {
    this.#throwIfAbortedByUser();
    const retryDelay = Math.min(await this.#calculateRetryDelay(error), maxSafeTimeout);
    const delayOptions = { signal: this.#userProvidedAbortSignal };
    const remainingTimeout = this.#getRemainingTotalTimeout();
    if (remainingTimeout === 0) {
      throw new TimeoutError(this.#sentRequest);
    }
    if (retryDelay >= remainingTimeout) {
      await delay(remainingTimeout, delayOptions);
      throw new TimeoutError(this.#sentRequest);
    }
    await delay(retryDelay, delayOptions);
    this.#throwIfTotalTimeoutExhausted();
    if (this.#abortController?.signal.aborted) {
      this.#abortController = new globalThis.AbortController;
      this.#options.signal = this.#createManagedSignal();
      this.#assignRequest(this.#withManagedSignal(this.request), this.#requestBodyCanBeCancelled);
    }
    if (isForceRetryError(error) && error.customRequest) {
      this.#assignRequest(this.#withManagedSignal(error.customRequest));
    }
    for (const hook of this.#options.hooks.beforeRetry) {
      let hookResult;
      try {
        hookResult = await this.#raceWithTimeout(async () => hook({
          request: this.request,
          options: this.#getNormalizedOptions(),
          error: NonError.wrap(error),
          retryCount: this.#retryCount + 1
        }));
      } catch (hookError) {
        this.#throwIfAbortedByUser();
        if (isError(hookError) && hookError !== error) {
          this.#beforeRetryHookError = hookError;
        }
        throw hookError;
      }
      if (hookResult === timedOut) {
        throw new TimeoutError(this.#sentRequest);
      }
      if (isRequest(hookResult)) {
        this.#assignRequest(this.#withManagedSignal(hookResult));
        break;
      }
      if (isResponse(hookResult)) {
        this.#hookResponses.add(hookResult);
        this.#retryCount++;
        return hookResult;
      }
      if (hookResult === stop) {
        return;
      }
      if (isNonArrayObject(hookResult)) {
        this.#applyBeforeRetryOptions(hookResult.options);
      }
    }
    this.#throwIfTotalTimeoutExhausted();
    this.#retryCount++;
    return this.#retry();
  }
  async#fetch() {
    cancelBody(this.#originalRequest, this.request);
    const nonRequestOptions = findUnknownOptions(this.#options);
    this.#retryLimit = normalizeRetryOptions(this.#options.retry).limit;
    const retryRequest = this.#retryLimit > 0 ? this.#withManagedSignal(this.request.clone()) : undefined;
    const request = this.#wrapRequestWithUploadProgress(this.request);
    try {
      const effectiveTimeout = this.#getEffectiveTimeout();
      this.#originalRequest = request;
      if (retryRequest) {
        this.request = retryRequest;
        this.#requestBodyCanBeCancelled = true;
      }
      const { fetch: fetch2 } = this.#options;
      const response = effectiveTimeout === undefined ? await fetch2(request, nonRequestOptions) : await timeout(request, nonRequestOptions, this.#abortController, {
        timeout: effectiveTimeout,
        fetch: fetch2
      });
      if (!isResponse(response)) {
        throw new TypeError("The `fetch` option must resolve with a `Response`");
      }
      if (this.#getRemainingTotalTimeout() === 0) {
        this.#abortController?.abort();
        cancelBody(response);
        throw new TimeoutError(request);
      }
      return this.#setResponseRequest(response, request);
    } catch (error) {
      cancelBody(retryRequest, this.request);
      cancelBody(request, this.request);
      this.#throwIfAbortedByUser();
      if (this.#getRemainingTotalTimeout() === 0) {
        this.#abortController?.abort();
        throw new TimeoutError(this.#sentRequest);
      }
      if (isRawNetworkError(error)) {
        throw new NetworkError(request, { cause: error });
      }
      throw error;
    }
  }
  #throwIfAbortedByUser() {
    this.#userProvidedAbortSignal?.throwIfAborted();
  }
  #getRemainingTotalTimeout() {
    return Math.max(0, this.#deadline - getCurrentTime());
  }
  #applyBeforeRetryOptions(options) {
    if (!isNonArrayObject(options)) {
      throw new TypeError("The `options` returned from a `beforeRetry` hook must be an object");
    }
    for (const key of Object.keys(options)) {
      if (!beforeRetryOptionKeys.includes(key)) {
        throw new TypeError(`The \`${key}\` option cannot be changed from a \`beforeRetry\` hook`);
      }
    }
    const mergedOptions = { ...this.#options, ...options };
    const updatedOptions = { ...mergedOptions, ...withAttemptDefaults(mergedOptions) };
    validateCallbackOptions(updatedOptions);
    validateTimeoutOption(updatedOptions.timeout, "timeout");
    Object.assign(this.#options, updatedOptions);
  }
  #getNormalizedOptions() {
    const { hooks, json, parseJson, stringifyJson, searchParams, timeout: timeout2, totalTimeout, maxResponseSize, throwHttpErrors, fetch: fetch2, ...normalizedOptions } = this.#options;
    return Object.freeze(normalizedOptions);
  }
  #assignRequest(request, requestBodyCanBeCancelled = false) {
    if (this.#requestBodyCanBeCancelled) {
      cancelBody(this.request, request);
    }
    this.request = request;
    this.#requestBodyCanBeCancelled = requestBodyCanBeCancelled;
  }
  #withManagedSignal(request) {
    if (!this.#options.signal || !isRequestInstance(request)) {
      return request;
    }
    return new globalThis.Request(request, {
      signal: this.#options.signal,
      referrer: request.referrer,
      referrerPolicy: request.referrerPolicy
    });
  }
  #getResponseRequest(response) {
    return this.#responseRequests.get(response) ?? this.#sentRequest;
  }
  #setResponseRequest(response, request) {
    this.#responseRequests.set(response, request);
    return response;
  }
  #limitResponseSize(response) {
    const request = this.#getResponseRequest(response);
    return this.#setResponseRequest(limitResponseSize(response, request, this.#options.maxResponseSize), request);
  }
  #wrapRequestWithUploadProgress(request) {
    if (!this.#options.onUploadProgress || !supportsRequestStreams || !request.body) {
      return request;
    }
    return streamRequest(request, this.#options.onUploadProgress, this.#options.body);
  }
}
// node_modules/ky/distribution/index.js
/*! MIT License © Sindre Sorhus */
var createRequest = (input, getOptions) => {
  try {
    return Ky.create(input, getOptions());
  } catch (error) {
    const result = Promise.reject(error);
    for (const type of getSupportedResponseTypes()) {
      result[type] = async () => result;
    }
    return result;
  }
};
var createInstance = (defaults) => {
  const ky = (input, options) => createRequest(input, () => validateAndMerge(defaults, options));
  for (const method of requestMethods) {
    ky[method] = (input, options) => createRequest(input, () => validateAndMerge(defaults, options, { method }));
  }
  ky.create = (newDefaults) => createInstance(validateAndMerge(newDefaults));
  ky.extend = (newDefaults) => {
    if (typeof newDefaults === "function") {
      newDefaults = newDefaults(validateAndMerge(cloneDeep(defaults)));
    }
    return createInstance(validateAndMerge(defaults, newDefaults));
  };
  ky.stop = stop;
  ky.retry = retry;
  return ky;
};
var ky = createInstance();
var distribution_default = ky;

// src/providers/realtor-queries.ts
var REALTOR_GRAPHQL_URL = "https://www.realtor.com/frontdoor/graphql";
var DEFAULT_HEADERS = {
  "Content-Type": "application/json",
  Accept: "*/*",
  "Accept-Language": "en-US,en;q=0.9",
  "Cache-Control": "no-cache",
  Origin: "https://www.realtor.com",
  Pragma: "no-cache",
  Referer: "https://www.realtor.com/",
  "rdc-client-name": "RDC_WEB_SRP_FS_PAGE",
  "rdc-client-version": "3.0.2515",
  "sec-ch-ua": '"Google Chrome";v="135", "Not-A.Brand";v="8", "Chromium";v="135"',
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-platform": '"macOS"',
  "sec-fetch-dest": "empty",
  "sec-fetch-mode": "cors",
  "sec-fetch-site": "same-site",
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
  "x-is-bot": "false"
};
function minifyQuery(query) {
  return query.replace(/\s+/g, " ").trim();
}
var SEARCH_SUGGESTIONS_QUERY = `
query Search_suggestions($searchInput: SearchSuggestionsInput!) {
  search_suggestions(search_input: $searchInput) {
    geo_results {
      text
      geo {
        _id
        mpr_id
        area_type
        city
        state_code
        postal_code
        centroid {
          lat
          lon
        }
      }
    }
  }
}
`;
var SHARED_HOME_FIELDS = `
  property_id
  href
  status
  flags {
    is_pending
    is_contingent
  }
  list_price
  description {
    sqft
    beds
    baths_full
    baths_half
    lot_sqft
    year_built
    garage
    text
  }
  hoa {
    fee
  }
  tags
  location {
    address {
      line
      street_number
      street_direction
      street_name
      street_suffix
      unit
      city
      state_code
      postal_code
      coordinate {
        lat
        lon
      }
    }
    county {
      name
    }
    neighborhoods {
      name
    }
  }
  primary_photo(https: true) {
    href
  }
  source {
    listing_id
  }
`;
function buildHomeSearchQuery(statuses) {
  const statusList = statuses.join(", ");
  return `
query GetHomeSearch($search_location: SearchLocation, $offset: Int) {
  home_search(
    query: {
      search_location: $search_location
      status: [${statusList}]
    }
    bucket: { sort: "fractal_v1.1.3_fr" }
    limit: 200
    offset: $offset
  ) {
    count
    total
    results {
      ${SHARED_HOME_FIELDS}
      current_estimates {
        estimate
      }
    }
  }
}
`;
}
var HOME_SEARCH_QUERY = buildHomeSearchQuery([
  "for_sale",
  "off_market",
  "sold"
]);
var HOME_DETAILS_QUERY = `
query GetHomeDetails($property_id: ID!) {
  home(property_id: $property_id) {
    ${SHARED_HOME_FIELDS}
    estimates {
      currentValues: current_values {
        estimate
      }
    }
  }
}
`;

// src/providers/realtor-client.ts
var DEFAULT_TIMEOUT_MS = 20000;
var DEFAULT_RETRY_LIMIT = 3;
var DEFAULT_BACKOFF_LIMIT_MS = 30000;
var REALTOR_PAGE_SIZE = 200;
var RETRY_STATUS_CODES = [429, 500, 502, 503, 504];
var NUMERIC_ID_RE = /^\d+$/;
var REALTOR_M_URL_RE = /^https?:\/\/(?:[^/]+\.)?realtor\.com\/.*?(?:_|\/)M(\d+(?:-\d+)*)(?:[/?#]|$)/i;
function resolveListingStatus(rawStatus, isPending, isContingent) {
  if (isPending || isContingent) {
    return "pending";
  }
  const normalized = typeof rawStatus === "string" ? rawStatus.trim().toLowerCase() : "";
  if (normalized === "for_sale" || normalized === "for sale")
    return "for_sale";
  if (normalized === "pending" || normalized === "contingent")
    return "pending";
  if (normalized === "sold")
    return "sold";
  return "off_market";
}
function resolveInspectTarget(idOrUrl) {
  const cleaned = idOrUrl.trim().replace(/^homeharvest:/, "").trim();
  if (NUMERIC_ID_RE.test(cleaned)) {
    return { kind: "direct_id", propertyId: cleaned };
  }
  const urlMatch = REALTOR_M_URL_RE.exec(cleaned);
  if (urlMatch?.[1]) {
    return { kind: "direct_id", propertyId: urlMatch[1].replace(/-/g, "") };
  }
  return { kind: "search", query: cleaned };
}
function pageTakeCount(fetched, limit, pageLen) {
  const remaining = Math.max(0, limit - fetched);
  return Math.max(0, Math.min(remaining, pageLen));
}
function shouldFetchNextPage(fetched, total, limit, pageSize, lastPageLen) {
  return fetched < limit && fetched < total && pageSize > 0 && lastPageLen > 0;
}
function extractMprId(geo) {
  if (typeof geo.mpr_id === "string" && geo.mpr_id.trim() !== "") {
    return geo.mpr_id.trim();
  }
  if (typeof geo.mpr_id === "number" && Number.isFinite(geo.mpr_id)) {
    return String(geo.mpr_id);
  }
  if (typeof geo._id === "string" && geo._id.startsWith("addr:")) {
    const stripped = geo._id.slice("addr:".length).trim();
    return stripped !== "" ? stripped : null;
  }
  return null;
}

class RealtorClient {
  http;
  constructor(options = {}) {
    const backoffLimit = options.backoffLimit ?? DEFAULT_BACKOFF_LIMIT_MS;
    this.http = distribution_default.create({
      timeout: options.timeout ?? DEFAULT_TIMEOUT_MS,
      retry: {
        limit: options.retryLimit ?? DEFAULT_RETRY_LIMIT,
        methods: ["post"],
        statusCodes: [...RETRY_STATUS_CODES],
        retryOnTimeout: true,
        jitter: true,
        backoffLimit,
        maxRetryAfter: backoffLimit,
        ...options.delay ? { delay: options.delay } : {}
      },
      headers: DEFAULT_HEADERS,
      ...options.fetch ? { fetch: options.fetch } : {}
    });
  }
  async postGraphQL(operationName, query, variables, dataFields) {
    let payload;
    try {
      payload = await this.http.post(REALTOR_GRAPHQL_URL, {
        json: {
          operationName,
          query: minifyQuery(query),
          variables
        }
      }).json();
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      if (isHTTPError(err)) {
        throw new AppError("UPSTREAM_ERROR", `Realtor.com ${operationName} returned HTTP ${err.response.status}`);
      }
      if (isTimeoutError(err)) {
        throw new AppError("UPSTREAM_ERROR", `Realtor.com ${operationName} timed out: ${err.message}`);
      }
      const message = err instanceof Error ? err.message : String(err);
      throw new AppError("UPSTREAM_ERROR", `Realtor.com ${operationName} request failed: ${message}`);
    }
    if (!payload || typeof payload !== "object") {
      throw new AppError("UPSTREAM_ERROR", `Realtor.com ${operationName} returned an invalid response`);
    }
    let resolved = undefined;
    if (payload.data && typeof payload.data === "object") {
      for (const field of dataFields) {
        const candidate = payload.data[field];
        if (candidate !== undefined && candidate !== null) {
          resolved = candidate;
          break;
        }
      }
    }
    if (resolved === undefined || resolved === null) {
      if (Array.isArray(payload.errors) && payload.errors.length > 0) {
        const msgs = payload.errors.map((e) => typeof e?.message === "string" ? e.message : JSON.stringify(e)).filter(Boolean);
        throw new AppError("UPSTREAM_ERROR", `Realtor.com ${operationName} GraphQL error: ${msgs.join("; ") || "Unknown error"}`);
      }
      return null;
    }
    return resolved;
  }
  async searchSuggestions(term) {
    const data = await this.postGraphQL("Search_suggestions", SEARCH_SUGGESTIONS_QUERY, { searchInput: { search_term: term } }, ["search_suggestions"]);
    const first = data?.geo_results?.[0];
    if (!first) {
      return null;
    }
    const geo = first.geo ?? {};
    const text = typeof first.text === "string" && first.text.trim() !== "" ? first.text.trim() : term;
    const areaType = typeof geo.area_type === "string" ? geo.area_type : null;
    const mprId = extractMprId(geo);
    const centroid = geo.centroid && typeof geo.centroid.lat === "number" && Number.isFinite(geo.centroid.lat) && typeof geo.centroid.lon === "number" && Number.isFinite(geo.centroid.lon) ? { lat: geo.centroid.lat, lng: geo.centroid.lon } : null;
    return { text, areaType, mprId, centroid };
  }
  async homeSearch(params) {
    if (params.limit <= 0) {
      return [];
    }
    const statuses = params.includeOffMarket ? ["for_sale", "off_market", "sold"] : ["for_sale"];
    const query = buildHomeSearchQuery(statuses);
    const results = [];
    let offset = 0;
    while (true) {
      let page;
      try {
        page = await this.postGraphQL("GetHomeSearch", query, {
          search_location: { location: params.locationText },
          offset
        }, ["home_search", "homeSearch"]);
      } catch (err) {
        if (results.length > 0) {
          break;
        }
        throw err;
      }
      if (!page || !Array.isArray(page.results)) {
        break;
      }
      const pageResults = page.results;
      const take = pageTakeCount(results.length, params.limit, pageResults.length);
      for (let i = 0;i < take; i++) {
        results.push(pageResults[i]);
      }
      const total = typeof page.total === "number" && Number.isFinite(page.total) ? page.total : results.length;
      if (!shouldFetchNextPage(results.length, total, params.limit, REALTOR_PAGE_SIZE, pageResults.length)) {
        break;
      }
      offset += pageResults.length;
    }
    return results;
  }
  async getHomeDetails(propertyId) {
    return this.postGraphQL("GetHomeDetails", HOME_DETAILS_QUERY, { property_id: propertyId }, ["home"]);
  }
}

// src/providers/homeharvest.ts
var REALTOR_BASE_URL = "https://www.realtor.com";
var PHOTO_THUMB_SUFFIX = "s.jpg";
var PHOTO_UPSCALE_SUFFIX = "od-w480_h360_x2.webp?w=1080&q=75";
function asRecord(val) {
  return val !== null && typeof val === "object" && !Array.isArray(val) ? val : null;
}
function asNum(val) {
  if (typeof val === "number" && Number.isFinite(val)) {
    return val;
  }
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}
function asStr(val) {
  return typeof val === "string" && val.trim() !== "" ? val.trim() : null;
}
function asId(val) {
  if (typeof val === "number" && Number.isFinite(val)) {
    return String(val);
  }
  return asStr(val);
}
function upscalePhotoUrl(rawPhoto) {
  const photoRec = asRecord(rawPhoto);
  const href = photoRec ? asStr(photoRec.href) : asStr(rawPhoto);
  if (!href) {
    return null;
  }
  if (href.endsWith(PHOTO_THUMB_SUFFIX)) {
    return `${href.slice(0, -PHOTO_THUMB_SUFFIX.length)}${PHOTO_UPSCALE_SUFFIX}`;
  }
  return href;
}
function normalizePropertyUrl(rawHref) {
  const href = asStr(rawHref);
  if (!href) {
    return null;
  }
  if (/^https?:\/\//i.test(href)) {
    return href;
  }
  if (href.startsWith("/")) {
    return `${REALTOR_BASE_URL}${href}`;
  }
  return `${REALTOR_BASE_URL}/realestateandhomes-detail/${href}`;
}
function formatAddress(location) {
  const addr = asRecord(location?.address);
  if (!addr) {
    return "Unknown address";
  }
  const streetLine = asStr(addr.line) ?? ([
    asStr(addr.street_number),
    asStr(addr.street_direction),
    asStr(addr.street_name),
    asStr(addr.street_suffix),
    asStr(addr.unit)
  ].filter(Boolean).join(" ") || null);
  const stateZip = [asStr(addr.state_code), asStr(addr.postal_code)].filter(Boolean).join(" ") || null;
  return [streetLine, asStr(addr.city), stateZip].filter(Boolean).join(", ") || "Unknown address";
}
function computeBaths(desc) {
  if (!desc) {
    return null;
  }
  const full = asNum(desc.baths_full);
  const half = asNum(desc.baths_half);
  if (full !== null || half !== null) {
    return (full ?? 0) + (half ?? 0) * 0.5;
  }
  return asNum(desc.baths);
}
function extractAvm(raw) {
  if (Array.isArray(raw.current_estimates) && raw.current_estimates.length > 0) {
    const est = asNum(asRecord(raw.current_estimates[0])?.estimate);
    if (est !== null) {
      return est;
    }
  }
  const estimates = asRecord(raw.estimates);
  if (estimates) {
    const values = Array.isArray(estimates.currentValues) ? estimates.currentValues : Array.isArray(estimates.current_values) ? estimates.current_values : null;
    if (values && values.length > 0) {
      const est = asNum(asRecord(values[0])?.estimate);
      if (est !== null) {
        return est;
      }
    }
  }
  return null;
}
function extractNeighborhoods(location) {
  const raw = location?.neighborhoods;
  if (typeof raw === "string") {
    return asStr(raw);
  }
  if (!Array.isArray(raw)) {
    return null;
  }
  const names = raw.map((item) => typeof item === "string" ? asStr(item) : asStr(asRecord(item)?.name)).filter((name) => name !== null);
  return names.length > 0 ? names.join(", ") : null;
}
function normalizeHomeSummary(raw) {
  const flags = asRecord(raw.flags);
  const status = resolveListingStatus(raw.status, Boolean(flags?.is_pending), Boolean(flags?.is_contingent));
  const listPrice = asNum(raw.list_price);
  const avm = extractAvm(raw);
  const resolved = resolveEffectivePrice({ status, listPrice, avm });
  const source = asRecord(raw.source);
  const rawId = asId(raw.property_id) ?? asId(source?.listing_id) ?? "unknown";
  const desc = asRecord(raw.description);
  const location = asRecord(raw.location);
  const addr = asRecord(location?.address);
  const coord = asRecord(addr?.coordinate);
  return {
    id: rawId.startsWith("homeharvest:") ? rawId : `homeharvest:${rawId}`,
    url: normalizePropertyUrl(raw.href),
    primaryPhoto: upscalePhotoUrl(raw.primary_photo),
    address: formatAddress(location),
    status,
    price: {
      effective: resolved?.value ?? null,
      source: resolved?.source ?? null,
      listPrice,
      avm
    },
    sqft: asNum(desc?.sqft),
    beds: asNum(desc?.beds),
    baths: computeBaths(desc),
    yearBuilt: asNum(desc?.year_built),
    lotSqft: asNum(desc?.lot_sqft),
    distanceMiles: null,
    lat: asNum(coord?.lat),
    lng: asNum(coord?.lon)
  };
}
function normalizeHomeDetails(raw) {
  const summary = normalizeHomeSummary(raw);
  const desc = asRecord(raw.description);
  const hoa = asRecord(raw.hoa);
  const location = asRecord(raw.location);
  const addr = asRecord(location?.address);
  const county = asRecord(location?.county);
  const tags = Array.isArray(raw.tags) ? raw.tags.filter((t) => typeof t === "string") : [];
  const description = asStr(desc?.text);
  const hasPool = tags.some((t) => t.toLowerCase().includes("pool")) || (description ? /\bpool\b/i.test(description) : false) ? true : null;
  const garage = asNum(desc?.garage);
  const parking = garage !== null && garage > 0 ? `${garage}-car garage` : null;
  return {
    ...summary,
    description,
    features: {
      hasPool,
      parking,
      lotSqft: summary.lotSqft,
      hoaFee: asNum(hoa?.fee),
      tags
    },
    locationDetails: {
      neighborhoods: extractNeighborhoods(location),
      county: asStr(county?.name),
      zipCode: asStr(addr?.postal_code)
    }
  };
}

class HomeHarvestProvider {
  client;
  constructor(deps = {}) {
    this.client = deps.client ?? new RealtorClient(deps.fetch ? { fetch: deps.fetch } : {});
  }
  async scout(query) {
    if (query.limit <= 0) {
      return [];
    }
    const suggestion = await this.client.searchSuggestions(query.location);
    if (!suggestion) {
      return [];
    }
    if (suggestion.areaType === "address" && suggestion.mprId) {
      const home = await this.client.getHomeDetails(suggestion.mprId);
      return home ? [normalizeHomeSummary(home)] : [];
    }
    const homes = await this.client.homeSearch({
      locationText: suggestion.text,
      includeOffMarket: query.includeOffMarket,
      limit: query.limit
    });
    return homes.map(normalizeHomeSummary);
  }
  async inspect(idOrUrl) {
    const target = resolveInspectTarget(idOrUrl);
    if (target.kind === "direct_id") {
      const home = await this.client.getHomeDetails(target.propertyId);
      return home ? normalizeHomeDetails(home) : null;
    }
    if (!target.query) {
      return null;
    }
    const suggestion = await this.client.searchSuggestions(target.query);
    if (!suggestion) {
      return null;
    }
    if (suggestion.areaType === "address" && suggestion.mprId) {
      const home = await this.client.getHomeDetails(suggestion.mprId);
      if (home) {
        return normalizeHomeDetails(home);
      }
    }
    const homes = await this.client.homeSearch({
      locationText: suggestion.text,
      includeOffMarket: true,
      limit: 1
    });
    if (homes.length === 0) {
      return null;
    }
    return normalizeHomeDetails(homes[0]);
  }
}

// src/providers/nominatim.ts
var LAT_LNG_RE = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/;
async function parseOrGeocodeLocation(input, fetchImpl = fetch) {
  const match = LAT_LNG_RE.exec(input);
  if (match) {
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { label: input.trim(), lat, lng };
    }
  }
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", input);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "us");
  let res;
  try {
    res = await fetchImpl(url.toString(), {
      headers: {
        "User-Agent": "home-scout-cli/0.1.0 (personal-scouting)"
      }
    });
  } catch (err) {
    throw new AppError("GEOCODE_FAILED", `Failed to contact Nominatim for "${input}": ${String(err)}`);
  }
  if (!res.ok) {
    throw new AppError("GEOCODE_FAILED", `Nominatim returned HTTP ${res.status} for "${input}"`);
  }
  const rows = await res.json();
  const first = rows[0];
  if (!first || first.lat === undefined || first.lon === undefined) {
    throw new AppError("GEOCODE_FAILED", `Could not geocode US location "${input}"`);
  }
  return {
    label: first.display_name ?? input,
    lat: Number(first.lat),
    lng: Number(first.lon)
  };
}

// src/core/scout.ts
function checkScoutArgs(hasLocation, hasWork, hasMaxDistance) {
  if (!hasLocation && !hasWork) {
    return "invalid_args";
  }
  if (hasMaxDistance && !hasWork) {
    return "invalid_args";
  }
  return "valid";
}
function checkInspectArgs(hasIdOrUrl) {
  return hasIdOrUrl ? "valid" : "invalid_args";
}
function computeFetchLimit(limit) {
  return Math.max(limit * 5, 100);
}
function withDistance(home, workLocation) {
  if (!workLocation || home.lat === null || home.lng === null) {
    return home;
  }
  const miles = Number(haversineMiles({ lat: home.lat, lng: home.lng }, workLocation).toFixed(2));
  return { ...home, distanceMiles: miles };
}
async function executeScout(input, deps = {}) {
  const provider = deps.provider ?? new HomeHarvestProvider;
  const geocode = deps.geocode ?? ((q) => parseOrGeocodeLocation(q));
  const location = input.location && input.location.length > 0 ? input.location : undefined;
  const work = input.work && input.work.length > 0 ? input.work : undefined;
  const hasMaxDistance = input.maxDistanceMiles !== undefined;
  const includeOffMarket = input.includeOffMarket ?? true;
  const limit = input.limit ?? 20;
  if (checkScoutArgs(Boolean(location), Boolean(work), hasMaxDistance) === "invalid_args") {
    if (!location && !work) {
      throw new AppError("INVALID_ARGS", "Provide at least --location or --work.", 2);
    }
    throw new AppError("INVALID_ARGS", "--max-distance requires --work.", 2);
  }
  const workLocation = work ? await geocode(work) : null;
  const searchLocation = location ?? work;
  const fetchLimit = computeFetchLimit(limit);
  const rawHomes = await provider.scout({
    location: searchLocation,
    includeOffMarket,
    limit: fetchLimit
  });
  const criteria = {
    ...input.minPrice !== undefined ? { minPrice: input.minPrice } : {},
    ...input.maxPrice !== undefined ? { maxPrice: input.maxPrice } : {},
    ...input.minSqft !== undefined ? { minSqft: input.minSqft } : {},
    ...input.maxSqft !== undefined ? { maxSqft: input.maxSqft } : {},
    ...input.maxDistanceMiles !== undefined ? { maxDistanceMiles: input.maxDistanceMiles } : {}
  };
  const enriched = rawHomes.map((h) => withDistance(h, workLocation));
  const filtered = enriched.filter((h) => matchesCriteria(h, criteria));
  const homes = sortAndLimitHomes(filtered, limit);
  return {
    query: {
      location: searchLocation,
      includeOffMarket,
      minPrice: input.minPrice,
      maxPrice: input.maxPrice,
      minSqft: input.minSqft,
      maxSqft: input.maxSqft,
      maxDistanceMiles: input.maxDistanceMiles,
      limit
    },
    workLocation,
    count: homes.length,
    homes
  };
}
async function executeInspect(input, deps = {}) {
  const provider = deps.provider ?? new HomeHarvestProvider;
  const geocode = deps.geocode ?? ((q) => parseOrGeocodeLocation(q));
  const idOrUrl = input.idOrUrl && input.idOrUrl.length > 0 ? input.idOrUrl : undefined;
  if (checkInspectArgs(Boolean(idOrUrl)) === "invalid_args") {
    throw new AppError("INVALID_ARGS", "idOrUrl is required.", 2);
  }
  const work = input.work && input.work.length > 0 ? input.work : undefined;
  const workLocation = work ? await geocode(work) : null;
  const details = await provider.inspect(idOrUrl);
  if (!details) {
    throw new AppError("NOT_FOUND", `No property found for "${idOrUrl}"`, 1);
  }
  return withDistance(details, workLocation);
}

// src/formatters/output.ts
function formatPrice(home) {
  if (home.price.effective === null)
    return "N/A";
  const tag = home.price.source === "list_price" ? "list" : "est";
  return `$${home.price.effective.toLocaleString("en-US")} (${tag})`;
}
function formatScoutOutput(result, json) {
  if (json) {
    return JSON.stringify(result, null, 2);
  }
  if (result.homes.length === 0) {
    return "No matching homes found.";
  }
  const lines = result.homes.map((h) => {
    const dist = h.distanceMiles !== null ? ` | ${h.distanceMiles.toFixed(1)} mi` : "";
    const sqft = h.sqft !== null ? `${h.sqft} sqft` : "? sqft";
    return `- [${h.status}] ${h.address} | ${formatPrice(h)} | ${sqft}${dist} | ${h.id}`;
  });
  return `Found ${result.count} home(s):
${lines.join(`
`)}`;
}
function formatInspectOutput(details, json) {
  if (json) {
    return JSON.stringify(details, null, 2);
  }
  const dist = details.distanceMiles !== null ? `Distance to work: ${details.distanceMiles.toFixed(1)} mi
` : "";
  const tags = details.features.tags.length > 0 ? `Tags: ${details.features.tags.join(", ")}
` : "";
  return [
    `${details.address} (${details.status})`,
    `Price: ${formatPrice(details)} | Sqft: ${details.sqft ?? "?"} | Beds/Baths: ${details.beds ?? "?"}/${details.baths ?? "?"}`,
    details.primaryPhoto ? `Photo: ${details.primaryPhoto}` : "",
    dist.trimEnd(),
    tags.trimEnd(),
    details.description ? `
${details.description}` : ""
  ].filter(Boolean).join(`
`);
}

// src/cli.ts
function parseOptionalInt(val) {
  const n = Number(val);
  if (!Number.isInteger(n) || n < 0) {
    throw new AppError("INVALID_ARGS", `Expected non-negative integer, got "${val}"`, 2);
  }
  return n;
}
function parseOptionalNumber(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) {
    throw new AppError("INVALID_ARGS", `Expected non-negative number, got "${val}"`, 2);
  }
  return n;
}
function emitError(err, useJson, stderr) {
  if (err instanceof AppError) {
    stderr(useJson ? JSON.stringify({ error: err.code, message: err.message }) + `
` : `Error [${err.code}]: ${err.message}
`);
    return err.exitCode;
  }
  const message = err instanceof Error ? err.message : String(err);
  stderr(useJson ? JSON.stringify({ error: "UNKNOWN_ERROR", message }) + `
` : `Error: ${message}
`);
  return 1;
}
function createProgram(deps = {}) {
  const stdout = deps.stdout ?? ((s) => process.stdout.write(s + `
`));
  const stderr = deps.stderr ?? ((s) => process.stderr.write(s));
  const isTTY = deps.isTTY ?? Boolean(process.stdout.isTTY);
  const program2 = new Command;
  program2.name("home-scout").description("Scout US homes (including off-market) for ChatGPT").version("0.3.0");
  program2.command("scout").description("Search and filter US homes by price, sqft, and distance to work").option("--location <query>", "City/state, ZIP, or address to search").option("--work <address-or-latlng>", "Work address or lat,lng for distance").option("--max-distance <miles>", "Max straight-line miles from --work", parseOptionalNumber).option("--min-price <usd>", "Minimum effective price (USD)", parseOptionalInt).option("--max-price <usd>", "Maximum effective price (USD)", parseOptionalInt).option("--min-sqft <sqft>", "Minimum living area (sqft)", parseOptionalInt).option("--max-sqft <sqft>", "Maximum living area (sqft)", parseOptionalInt).option("--include-off-market", "Include off-market and sold homes", true).option("--no-include-off-market", "Only include homes currently for sale").option("--limit <n>", "Maximum number of homes to return", parseOptionalInt, 20).option("--json", "Output JSON", false).action(async (opts) => {
    const useJson = opts.json || !isTTY;
    try {
      const result = await executeScout({
        location: opts.location,
        work: opts.work,
        maxDistanceMiles: opts.maxDistance,
        minPrice: opts.minPrice,
        maxPrice: opts.maxPrice,
        minSqft: opts.minSqft,
        maxSqft: opts.maxSqft,
        includeOffMarket: opts.includeOffMarket,
        limit: opts.limit
      }, { provider: deps.provider, geocode: deps.geocode });
      stdout(formatScoutOutput(result, useJson));
    } catch (err) {
      const code = emitError(err, useJson, stderr);
      if (deps.throwOnError) {
        throw new CommanderError(code, "APP_ERROR", String(err));
      }
      process.exitCode = code;
    }
  });
  program2.command("inspect").description("Fetch full description and property features for a home").argument("<id-or-url>", "Property ID, homeharvest:<id>, address, or URL").option("--work <address-or-latlng>", "Work address or lat,lng for distance").option("--json", "Output JSON", false).action(async (idOrUrl, opts) => {
    const useJson = opts.json || !isTTY;
    try {
      const withDist = await executeInspect({ idOrUrl, work: opts.work }, { provider: deps.provider, geocode: deps.geocode });
      stdout(formatInspectOutput(withDist, useJson));
    } catch (err) {
      const code = emitError(err, useJson, stderr);
      if (deps.throwOnError) {
        throw new CommanderError(code, "APP_ERROR", String(err));
      }
      process.exitCode = code;
    }
  });
  return program2;
}
if (false) {}

// src/bundle-entry.ts
await createProgram().parseAsync(process.argv);
