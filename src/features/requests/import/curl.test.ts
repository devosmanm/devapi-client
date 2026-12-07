import { describe, expect, it } from 'vitest';
import { parseCurl, MAX_CURL_CHARS } from './curl';

function ok(command: string) {
  const result = parseCurl(command);
  if (!result.ok) throw new Error(`Expected an import, got: ${result.error}`);
  return result;
}
const fails = (command: string) => {
  const result = parseCurl(command);
  if (result.ok) throw new Error('Expected a failure');
  return result.error;
};
const row = (key: string, value: string) => ({ key, value, enabled: true });

describe('the basics', () => {
  it('reads a plain GET and names the request after the method and path', () => {
    const { values, warnings } = ok('curl https://api.example.test/users/42');
    expect(values).toMatchObject({
      name: 'GET /users/42',
      method: 'GET',
      urlTemplate: 'https://api.example.test/users/42',
      description: '',
    });
    expect(values.config).toEqual({ queryParams: [], headers: [], body: { type: 'none' } });
    expect(warnings).toEqual([]);
  });

  it('splits the query string into parameter rows, decoded', () => {
    const { values } = ok("curl 'https://x.test/search?q=hello+world&tag=a%26b&flag&empty=#top'");
    expect(values.urlTemplate).toBe('https://x.test/search');
    expect(values.config.queryParams).toEqual([
      row('q', 'hello world'),
      row('tag', 'a&b'),
      row('flag', ''),
      row('empty', ''),
    ]);
  });

  it('accepts curl.exe and a leading path', () => {
    expect(ok('curl.exe https://x.test').values.method).toBe('GET');
    expect(ok('/usr/bin/curl https://x.test').values.method).toBe('GET');
  });

  it('adds http:// like curl does, and says so', () => {
    const { values, warnings } = ok('curl localhost:3000/ping');
    expect(values.urlTemplate).toBe('http://localhost:3000/ping');
    expect(warnings.join(' ')).toMatch(/http:\/\/ was added/);
  });

  it('keeps a {{variable}} address as it is', () => {
    expect(ok('curl {{baseUrl}}/users').values.urlTemplate).toBe('{{baseUrl}}/users');
  });
});

describe('method', () => {
  it.each([
    ['curl -X DELETE https://x.test/a', 'DELETE'],
    ['curl --request=PATCH https://x.test/a', 'PATCH'],
    ['curl -XPUT https://x.test/a', 'PUT'],
    ['curl -I https://x.test/a', 'HEAD'],
    ['curl --head https://x.test/a', 'HEAD'],
    ['curl -d a=1 https://x.test/a', 'POST'],
    ['curl -X put -d a=1 https://x.test/a', 'PUT'],
  ])('%s -> %s', (command, method) => {
    expect(ok(command).values.method).toBe(method);
  });

  it('falls back to GET for a method it does not know, and says so', () => {
    const { values, warnings } = ok('curl -X PROPFIND https://x.test/a');
    expect(values.method).toBe('GET');
    expect(warnings.join(' ')).toMatch(/PROPFIND/);
  });
});

describe('headers and login', () => {
  it('reads headers, in any quoting style, and drops Content-Length', () => {
    const { values } = ok(
      `curl https://x.test -H 'Accept: text/html' -H "X-Trace: a:b" --header 'Content-Length: 12' -H "Empty;"`,
    );
    expect(values.config.headers).toEqual([row('Accept', 'text/html'), row('X-Trace', 'a:b')]);
  });

  it('turns a Bearer header into the Auth setting, not a header', () => {
    const { values } = ok("curl https://x.test -H 'Authorization: Bearer abc.def.ghi'");
    expect(values.config.auth).toEqual({ type: 'bearer', token: { value: 'abc.def.ghi' } });
    expect(values.config.headers).toEqual([]);
  });

  it('turns -u user:pass and a Basic header into basic auth', () => {
    expect(ok('curl -u alice:s3cret:with:colons https://x.test').values.config.auth).toEqual({
      type: 'basic',
      username: 'alice',
      password: { value: 's3cret:with:colons' },
    });
    const basic = ok(`curl https://x.test -H 'Authorization: Basic ${btoa('bob:pw')}'`);
    expect(basic.values.config.auth).toEqual({
      type: 'basic',
      username: 'bob',
      password: { value: 'pw' },
    });
  });

  it('keeps an unknown Authorization scheme as a plain header', () => {
    const { values } = ok("curl https://x.test -H 'Authorization: Digest abc'");
    expect(values.config.auth).toBeUndefined();
    expect(values.config.headers).toEqual([row('Authorization', 'Digest abc')]);
  });

  it('reads --oauth2-bearer, cookies, user agent and referer', () => {
    const { values } = ok(
      "curl https://x.test --oauth2-bearer tok -b 'a=1; b=2' -A 'my-agent' -e https://ref.test",
    );
    expect(values.config.auth).toEqual({ type: 'bearer', token: { value: 'tok' } });
    expect(values.config.headers).toEqual([
      row('Cookie', 'a=1; b=2'),
      row('User-Agent', 'my-agent'),
      row('Referer', 'https://ref.test'),
    ]);
  });

  it('says when it used only the last of several logins', () => {
    const { warnings } = ok("curl -u a:b -H 'Authorization: Bearer x' https://x.test");
    expect(warnings.join(' ')).toMatch(/More than one login/);
  });
});

describe('body', () => {
  it('reads a JSON body, and the app sets its Content-Type', () => {
    const { values } = ok(
      `curl -X POST https://x.test/u -H 'Content-Type: application/json' -d '{"name":"Ada","n":[1,2]}'`,
    );
    expect(values.config.body).toEqual({ type: 'json', content: '{"name":"Ada","n":[1,2]}' });
    expect(values.config.headers).toEqual([]);
  });

  it('keeps a JSON Content-Type that carries more than the default', () => {
    const { values } = ok(
      `curl https://x.test -H 'Content-Type: application/json; charset=utf-8' -d '{"a":1}'`,
    );
    expect(values.config.headers).toEqual([row('Content-Type', 'application/json; charset=utf-8')]);
  });

  it('recognises JSON without a Content-Type, as an editor would', () => {
    expect(ok(`curl https://x.test --data-raw '{"a":1}'`).values.config.body.type).toBe('json');
    expect(ok(`curl https://x.test -d '[1,2]'`).values.config.body.type).toBe('json');
  });

  it('turns repeated -d into one form, joined with &', () => {
    const { values } = ok('curl https://x.test -d a=1 -d "b=two words" --data c=%26');
    expect(values.config.body).toEqual({
      type: 'form',
      fields: [row('a', '1'), row('b', 'two words'), row('c', '&')],
    });
  });

  it('encodes --data-urlencode', () => {
    const { values } = ok("curl https://x.test --data-urlencode 'q=a b&c' --data-urlencode 'n=é'");
    expect(values.config.body).toEqual({
      type: 'form',
      fields: [row('q', 'a b&c'), row('n', 'é')],
    });
  });

  it('keeps other text as a text body', () => {
    const { values } = ok(`curl https://x.test -H 'Content-Type: text/xml' -d '<a>1</a>'`);
    expect(values.config.body).toEqual({ type: 'text', content: '<a>1</a>' });
    expect(values.config.headers).toEqual([row('Content-Type', 'text/xml')]);
  });

  it('--json sets the body, the headers and the method', () => {
    const { values } = ok(`curl --json '{"a":1}' https://x.test`);
    expect(values.method).toBe('POST');
    expect(values.config.body).toEqual({ type: 'json', content: '{"a":1}' });
    expect(values.config.headers).toEqual([row('Accept', 'application/json')]);
  });

  it('-G moves the data into the query string', () => {
    const { values } = ok('curl -G https://x.test/s -d q=cats -d page=2');
    expect(values.method).toBe('GET');
    expect(values.config.body).toEqual({ type: 'none' });
    expect(values.config.queryParams).toEqual([row('q', 'cats'), row('page', '2')]);
  });

  it('does not read files named with @, and says so', () => {
    const { values, warnings } = ok('curl https://x.test -d @secrets.json');
    expect(values.config.body).toEqual({ type: 'none' });
    expect(warnings.join(' ')).toMatch(/file/);
  });
});

describe('what cannot be imported is reported, not hidden', () => {
  it.each([
    ['-F a=b', /multipart/i],
    ['-k', /insecure/i],
    ['-x http://proxy:8080', /proxy/i],
    ['--cert c.pem', /certificate/i],
    ['-T file.bin', /Uploading/],
  ])('%s', (option, message) => {
    expect(ok(`curl ${option} https://x.test`).warnings.join(' ')).toMatch(message);
  });

  it('ignores options that do not change the request', () => {
    const { values, warnings } = ok('curl -sSL --compressed -v -o out.txt https://x.test/a');
    expect(values.urlTemplate).toBe('https://x.test/a');
    expect(warnings).toEqual([]);
  });

  it('turns -m into a timeout and keeps it inside the allowed range', () => {
    expect(ok('curl -m 5 https://x.test').values.config.timeoutMs).toBe(5000);
    const long = ok('curl --max-time 600 https://x.test');
    expect(long.values.config.timeoutMs).toBe(60_000);
    expect(long.warnings.join(' ')).toMatch(/60 seconds/);
  });
});

describe('shell syntax', () => {
  it('joins lines that end in a backslash', () => {
    const { values } = ok("curl 'https://x.test/a' \\\n  -H 'A: 1' \\\r\n  -H 'B: 2'");
    expect(values.config.headers).toEqual([row('A', '1'), row('B', '2')]);
  });

  it("reads escapes inside double quotes and $'...' quotes", () => {
    const command = String.raw`curl https://x.test -H "X: say \"hi\"" -H $'Y: a\tb' --data-raw $'{"a":"A\x42"}'`;
    // The text really contains a backslash-t and a backslash-x42, which only the parser decodes.
    expect(command).toContain('\\tb');
    const { values } = ok(command);
    expect(values.config.headers).toEqual([row('X', 'say "hi"'), row('Y', 'a\tb')]);
    expect(values.config.body).toEqual({ type: 'json', content: '{"a":"AB"}' });
  });

  it('stops at a pipe or a second command and says so', () => {
    const { values, warnings } = ok('curl https://x.test/a | jq . ; curl https://evil.test');
    expect(values.urlTemplate).toBe('https://x.test/a');
    expect(warnings.join(' ')).toMatch(/Only the first command/);
  });

  it('never expands $VAR, $(...) or backticks: they stay as typed', () => {
    const { values } = ok('curl "https://x.test/$(whoami)" -H "X: $HOME `id`"');
    expect(values.urlTemplate).toBe('https://x.test/$(whoami)');
    expect(values.config.headers).toEqual([row('X', '$HOME `id`')]);
  });
});

describe('refusals', () => {
  it('asks for a command when the text is empty', () => {
    expect(fails('   ')).toMatch(/Paste a cURL command/);
  });

  it('refuses text that is not a curl command', () => {
    expect(fails('wget https://x.test')).toMatch(/must start with "curl"/);
    expect(fails('https://x.test')).toMatch(/must start with "curl"/);
  });

  it('refuses a command with no address', () => {
    expect(fails('curl -X POST -H "A: b"')).toMatch(/No address/);
  });

  it('refuses addresses that are not http or https', () => {
    expect(fails('curl file:///etc/passwd')).toMatch(/Only http/);
    expect(fails('curl ftp://x.test/f')).toMatch(/Only http/);
    expect(fails('curl javascript://x.test/%0Aalert(1)')).toMatch(/Only http/);
  });

  it('refuses an unclosed quote', () => {
    expect(fails("curl 'https://x.test")).toMatch(/never closed/);
    expect(fails('curl "https://x.test')).toMatch(/never closed/);
  });

  it('points a Windows cmd command at the bash copy', () => {
    expect(fails('curl "https://x.test" ^\n  -H "a: b"')).toMatch(/cURL \(bash\)/);
  });

  it('refuses a command that is far too long', () => {
    expect(fails(`curl https://x.test/${'a'.repeat(MAX_CURL_CHARS)}`)).toMatch(/too long/);
  });
});

describe('limits', () => {
  it('keeps at most 100 headers and says so', () => {
    const many = Array.from({ length: 120 }, (_, i) => `-H 'H${i}: v'`).join(' ');
    const { values, warnings } = ok(`curl https://x.test ${many}`);
    expect(values.config.headers).toHaveLength(100);
    expect(warnings.join(' ')).toMatch(/first 100 headers/);
  });

  it('never leaves a request name longer than the app allows', () => {
    expect(ok(`curl https://x.test/${'a'.repeat(500)}`).values.name.length).toBe(120);
  });
});
