import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EnvParseError, parseEnv } from "../src/index.js";

describe("parseEnv", () => {
  it("parses simple assignments, comments, and blank lines", () => {
    const parsed = parseEnv(`
# Application
NODE_ENV=development

PORT=3000
`);
    assert.deepEqual(parsed, {
      NODE_ENV: "development",
      PORT: "3000",
    });
  });

  it("supports export KEY=VALUE syntax", () => {
    const parsed = parseEnv("export API_HOST=localhost\nexport  PORT=8080\n");
    assert.deepEqual(parsed, {
      API_HOST: "localhost",
      PORT: "8080",
    });
  });

  it("parses single-quoted values literally", () => {
    const parsed = parseEnv("NAME='My App'\nRAW='no \\n escape'\n");
    assert.equal(parsed.NAME, "My App");
    assert.equal(parsed.RAW, "no \\n escape");
  });

  it("parses double-quoted values and escape sequences", () => {
    const parsed = parseEnv('GREETING="Hello\\nWorld"\nQUOTE="He said \\"hi\\""\nPATH_VALUE="C:\\\\temp"\n');
    assert.equal(parsed.GREETING, "Hello\nWorld");
    assert.equal(parsed.QUOTE, 'He said "hi"');
    assert.equal(parsed.PATH_VALUE, "C:\\temp");
  });

  it("supports multiline quoted values", () => {
    const parsed = parseEnv('NOTE="line1\nline2"\nBLOCK=\'alpha\nbeta\'\n');
    assert.equal(parsed.NOTE, "line1\nline2");
    assert.equal(parsed.BLOCK, "alpha\nbeta");
  });

  it("supports escaped newlines in unquoted and double-quoted values", () => {
    const parsed = parseEnv("LONG=hello\\\nworld\nQUOTED=\"foo\\\nbar\"\n");
    assert.equal(parsed.LONG, "helloworld");
    assert.equal(parsed.QUOTED, "foobar");
  });

  it("strips inline comments from unquoted values", () => {
    const parsed = parseEnv("FOO=bar # trailing comment\nHASH=value#notcomment\n");
    assert.equal(parsed.FOO, "bar");
    assert.equal(parsed.HASH, "value#notcomment");
  });

  it("keeps hashes inside quoted values", () => {
    const parsed = parseEnv('FOO="bar # still value"\n');
    assert.equal(parsed.FOO, "bar # still value");
  });

  it("parses empty values", () => {
    const parsed = parseEnv("EMPTY=\nBLANK=\"\"\n");
    assert.equal(parsed.EMPTY, "");
    assert.equal(parsed.BLANK, "");
  });

  it("allows spaces around equals", () => {
    const parsed = parseEnv("SPACED = value\n");
    assert.equal(parsed.SPACED, "value");
  });

  it("strips a UTF-8 BOM", () => {
    const parsed = parseEnv("\uFEFFKEY=value\n");
    assert.equal(parsed.KEY, "value");
  });

  it("throws EnvParseError for unterminated quotes", () => {
    assert.throws(() => parseEnv('BROKEN="nope\n'), (error: unknown) => {
      assert.ok(error instanceof EnvParseError);
      assert.equal(error.issues.length, 1);
      assert.match(error.issues[0]?.message ?? "", /Unterminated double-quoted value/);
      return true;
    });
  });

  it("throws EnvParseError for invalid keys", () => {
    assert.throws(() => parseEnv("123=bad\n"), (error: unknown) => {
      assert.ok(error instanceof EnvParseError);
      assert.match(error.message, /Invalid key/);
      return true;
    });
  });

  it("throws EnvParseError when '=' is missing", () => {
    assert.throws(() => parseEnv("NOVALUE\n"), (error: unknown) => {
      assert.ok(error instanceof EnvParseError);
      assert.match(error.message, /Expected '=' after key/);
      return true;
    });
  });
});
