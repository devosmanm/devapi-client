// The words of the built-in help, written for people who are not programmers. It is plain data:
// nothing here is HTML. Keep it in step with the screens: use the same names they show.
//
// Two marks are allowed inside the text of a block (not in titles or summaries):
//   **Send**           something on the screen that you press, open or choose
//   `{{baseUrl}}`    something you type or read exactly as written

export type Block =
  | { kind: 'text'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'steps'; items: string[] }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; head: [string, string]; rows: [string, string][] }
  | { kind: 'example'; label: string; code: string }
  | { kind: 'tip'; text: string }
  | { kind: 'warning'; text: string };

export type Topic = {
  id: string;
  title: string;
  /** One sentence: shown in the small tooltip and under the title. */
  summary: string;
  blocks: Block[];
};

export type Group = { title: string; topics: Topic[] };

const text = (value: string): Block => ({ kind: 'text', text: value });
const heading = (value: string): Block => ({ kind: 'heading', text: value });
const steps = (...items: string[]): Block => ({ kind: 'steps', items });
const list = (...items: string[]): Block => ({ kind: 'list', items });
const table = (head: [string, string], ...rows: [string, string][]): Block => ({
  kind: 'table',
  head,
  rows,
});
const example = (label: string, code: string): Block => ({ kind: 'example', label, code });
const tip = (value: string): Block => ({ kind: 'tip', text: value });
const warning = (value: string): Block => ({ kind: 'warning', text: value });

export const GROUPS: Group[] = [
  {
    title: 'Getting started',
    topics: [
      {
        id: 'what-is-this',
        title: 'What DevAPI Studio does',
        summary: 'Send messages to a web service, see what it answers, and keep them organised.',
        blocks: [
          text(
            'Apps and websites talk to each other through an API. One program asks for something, and another answers.',
          ),
          text(
            'DevAPI Studio lets you ask the question yourself, read the answer, and save your work.',
          ),
          heading('Words you will see'),
          table(
            ['Word', 'What it means'],
            ['Request', 'The message you send. For example, “Give me the list of users.”'],
            ['Response', 'The answer that comes back.'],
            ['Collection', 'A named group of saved requests, usually one for each project.'],
            ['Environment', 'A set of values that change between places, such as test and live.'],
            ['Workspace', 'Your own space, which holds everything above.'],
          ),
        ],
      },
      {
        id: 'first-request',
        title: 'Send your first request',
        summary: 'Create a collection, add a request, type an address and press Send.',
        blocks: [
          steps(
            'In the left panel, press **+** and choose **New collection**. Give it a name.',
            'Press **+** again and choose **New request**.',
            'Type a web address in the address box.',
            'Press **Send**. The answer appears below.',
            'Press **Create request** to keep it, and choose your collection.',
          ),
          example(
            'An address you can practise with (a free sample service run by others)',
            'https://jsonplaceholder.typicode.com/users/1',
          ),
          tip('Press `Ctrl+Enter` to send the request you are editing.'),
          heading('If nothing comes back'),
          list(
            'Check the spelling. The address should start with `https://`.',
            'Your own computer (`localhost`) and private office networks cannot be reached.',
            'Some servers have sending switched off. The message on screen says so.',
            'On a demo server, sending may be a short daily free trial: a few minutes, a few requests, and only some test sites. It starts again the next day. The message on screen says what is left.',
          ),
        ],
      },
    ],
  },
  {
    title: 'Organising your work',
    topics: [
      {
        id: 'collections',
        title: 'Collections, folders and requests',
        summary: 'Keep saved requests grouped, so you can find them again.',
        blocks: [
          text(
            'A collection holds your requests. Inside it you can make folders, such as “Users” and “Orders”, up to five levels deep.',
          ),
          steps(
            'Press **+** in the left panel to make a collection.',
            'Open the **⋯** menu beside a name to add a folder, rename, move or delete.',
            'Click a request to open it. It appears as a tab at the top. You can have eight tabs open.',
          ),
          warning(
            'Deleting a collection or folder also deletes everything inside it. This cannot be undone.',
          ),
        ],
      },
      {
        id: 'import-curl',
        title: 'Import from cURL',
        summary: 'Paste a cURL command and get a ready-made request.',
        blocks: [
          text(
            'cURL is a common way to write a request as text. Many websites show examples in this form, and your browser can copy one for you.',
          ),
          example('A cURL command looks like this', 'curl https://api.example.com/users'),
          steps(
            'Press **+** in the left panel and choose **Import from cURL…**.',
            'Paste the command and press **Import**.',
            'Check the request, then save it.',
          ),
          text('Nothing is sent until you press **Send**.'),
          tip(
            'In your browser’s developer tools, choose **Copy as cURL (bash)**, not the Windows version.',
          ),
        ],
      },
      {
        id: 'import-postman',
        title: 'Import from Postman',
        summary: 'Bring a whole collection over from the Postman app.',
        blocks: [
          steps(
            'In Postman, export your collection as **Collection v2.1**. You get a `.json` file.',
            'Here, press **+** and choose **Import from Postman…**.',
            'Choose the file (5 MB at most) and press **Import**.',
          ),
          text('You then see:'),
          list(
            'how many requests were imported;',
            'which variables you still need to create;',
            'anything that could not be brought over.',
          ),
          tip('Scripts inside a Postman file are never run or saved.'),
        ],
      },
      {
        id: 'search',
        title: 'Search and keyboard shortcuts',
        summary: 'Find anything quickly from the keyboard.',
        blocks: [
          table(
            ['Press', 'To'],
            ['Ctrl+K (Cmd+K on a Mac)', 'Search requests, folders and collections.'],
            ['Ctrl+Enter', 'Send the request you are editing.'],
            ['Esc', 'Close search, menus and pop-ups.'],
            ['Left and right arrows', 'Move between tabs.'],
          ),
        ],
      },
    ],
  },
  {
    title: 'Building a request',
    topics: [
      {
        id: 'methods',
        title: 'Methods and the address',
        summary: 'The method says what you want to do; the address says where.',
        blocks: [
          table(
            ['Method', 'Usually means'],
            ['GET', 'Show me something. Nothing is changed.'],
            ['POST', 'Create something new.'],
            ['PUT', 'Replace something.'],
            ['PATCH', 'Change part of something.'],
            ['DELETE', 'Remove something.'],
          ),
          text('The address, also called the URL, is where your request goes.'),
          example('An address', 'https://api.example.com/users'),
          warning('On a live system, DELETE, PUT and PATCH change real data.'),
        ],
      },
      {
        id: 'params',
        title: 'Params (parts after the ?)',
        summary: 'Extra details added to the end of the address, such as a search word.',
        blocks: [
          example(
            'An address with two params',
            'https://shop.example.com/products?color=red&page=2',
          ),
          text('Here, `color` is `red` and `page` is `2`.'),
          text('Type each param on its own row. The address is built for you.'),
          tip('Untick **Use** on a row to leave it out without deleting it.'),
        ],
      },
      {
        id: 'headers',
        title: 'Headers',
        summary: 'Notes about your message, such as who you are or what format you accept.',
        blocks: [
          text(
            'Headers travel with a request but are not part of its content. The service’s instructions usually say which ones to add.',
          ),
          table(
            ['Header', 'What it is for'],
            ['Accept', 'The kind of answer you want, such as `application/json`.'],
            ['Content-Type', 'The kind of content you are sending.'],
            ['Authorization', 'Your proof of identity.'],
          ),
          tip('Private header values are stored encrypted and never shown again.'),
        ],
      },
      {
        id: 'auth',
        title: 'Auth (proving who you are)',
        summary: 'How the service knows you are allowed to ask.',
        blocks: [
          text('Open the **Auth** tab and choose the kind that the service asks for.'),
          table(
            ['Kind', 'When to use it'],
            ['None', 'The service is open to everyone.'],
            ['Bearer token', 'You were given a token: a long, temporary key.'],
            ['Basic', 'You sign in with a username and password.'],
            ['API key', 'You were given a named key, sent in a header or in the address.'],
          ),
          tip(
            'Saved passwords and keys are encrypted and show as **Stored securely**. Press **Replace** to change one.',
          ),
        ],
      },
      {
        id: 'body',
        title: 'Body (the content you send)',
        summary: 'The data you send when creating or changing something.',
        blocks: [
          table(
            ['Type', 'Use it for'],
            ['None', 'GET requests and most DELETE requests.'],
            ['JSON', 'The most common format for data.'],
            ['Text', 'Plain text or another format.'],
            ['Form (URL-encoded)', 'Pairs of names and values, like a web form.'],
          ),
          example('JSON looks like this', '{\n  "name": "Ada",\n  "age": 36\n}'),
          tip('Sending files is not supported yet.'),
        ],
      },
      {
        id: 'environments',
        title: 'Environments and variables',
        summary: 'Store values once and reuse them, with different values for test and live.',
        blocks: [
          text(
            'A variable is a name that stands for a value. Put the name inside double curly brackets, and the app swaps in the value when you send.',
          ),
          example('You write', '{{baseUrl}}/users'),
          example('The app sends', 'https://api.test.example.com/users'),
          heading('Set one up'),
          steps(
            'Open **Environments**, type a name such as “Test”, and press **Create environment**.',
            'Open it and press **Add variable**.',
            'Enter the name `baseUrl` and the value `https://api.test.example.com`.',
            'For a password or key, tick **Secret**.',
            'Press **Save**.',
          ),
          text('A secret is stored encrypted and is never shown again.'),
          heading('Use it'),
          steps(
            'Open a request and choose your environment in the **Environment** list.',
            'Type `{{baseUrl}}` wherever you need the value.',
          ),
          tip('Changing the environment changes every value at once. Your requests stay the same.'),
        ],
      },
      {
        id: 'save-values',
        title: 'Save values from a response',
        summary: 'Copy something from an answer, such as a token, to use in the next request.',
        blocks: [
          text(
            'For example, signing in gives you a token, and your next request needs it. The app can save it, so you do not copy it by hand.',
          ),
          steps(
            'Open the **Save values** tab and press **Add a value to save**.',
            'Choose where the value is: **JSON field** or **Header**.',
            'For a JSON field, type where to find it, such as `$.data.token`.',
            'Give it a variable name, such as `token`.',
            'Choose an environment and press **Send**.',
          ),
          text('Your other requests can now use `{{token}}`.'),
          heading('How to point at a field'),
          table(
            ['You type', 'It takes'],
            ['$.data.token', 'The “token” inside “data”.'],
            ['$.items[0].id', 'The “id” of the first item in the “items” list.'],
          ),
        ],
      },
      {
        id: 'request-settings',
        title: 'Request settings and limits',
        summary: 'How long to wait for an answer, and the size limits.',
        blocks: [
          table(
            ['Limit', 'Value'],
            ['Waiting time (timeout)', '30 seconds normally, 60 seconds at most.'],
            ['Response size', 'Anything over 10 MB is cut off.'],
            ['Redirects', 'Up to 3 are followed.'],
            ['Web ports', 'Only 80, 443, 8080 and 8443.'],
          ),
          tip(
            'Change the waiting time in the request’s **Settings** tab. It is entered in milliseconds: `1000` is one second.',
          ),
        ],
      },
    ],
  },
  {
    title: 'Results and testing',
    topics: [
      {
        id: 'responses',
        title: 'Reading a response',
        summary: 'The status number, the time, the size and the content that came back.',
        blocks: [
          text('The status number tells you how it went.'),
          table(
            ['Status', 'Meaning'],
            ['200–299', 'It worked.'],
            ['300–399', 'What you asked for is somewhere else (a redirect).'],
            ['400–499', 'The request had a problem. 401 means not signed in; 404 means not found.'],
            ['500–599', 'The service itself had a problem.'],
          ),
          heading('What came back'),
          list(
            '**Body** is the content. **Pretty** is easier to read; **Raw** is exactly as received.',
            '**Headers** and **Cookies** are extra information sent by the service.',
          ),
          tip(
            '“No response” means nothing came back at all, for example because of a wrong address or no connection.',
          ),
        ],
      },
      {
        id: 'tests',
        title: 'Tests (automatic checks)',
        summary: 'Let the app check the answer for you.',
        blocks: [
          steps(
            'Save the request.',
            'Open the **Tests** tab and press **Add assertion**. An assertion is one check.',
            'Choose what to check, then press **Save assertions**.',
            'Press **Run tests**. Each check shows **Passed** or **Failed**.',
          ),
          heading('Things you can check'),
          list(
            'The status is 200.',
            'The answer arrives in under 1,000 milliseconds.',
            'The content contains a certain word.',
            'A field in the content equals a certain value.',
            'A header exists.',
          ),
        ],
      },
      {
        id: 'runner',
        title: 'Run a whole collection',
        summary: 'Send every request in a collection or folder, one after another.',
        blocks: [
          steps(
            'Open a collection or folder and press **Run**.',
            'Choose an environment.',
            'Untick any request you want to skip. Use the arrows to change the order.',
            'Press the **Run** button. Each request shows **Passed** or **Failed**, with the reason.',
          ),
          heading('What counts as passed'),
          list(
            'A request with tests passes when all its tests pass.',
            'A request without tests passes when its status is below 400.',
          ),
          text('Values saved by one request can be used by the next.'),
          warning(
            'These are real requests, including ones that change or delete data. Keep the page open: leaving it stops the run.',
          ),
        ],
      },
      {
        id: 'history',
        title: 'History',
        summary: 'A list of what you sent recently, and how it went.',
        blocks: [
          text(
            'History keeps the method, the address (without the part after the question mark), the result, the time and the size. It never keeps headers or content.',
          ),
          list(
            'The newest 500 entries are kept, for up to 30 days.',
            'On a narrow screen, press **i** to see all the details.',
            'Press **✕** to delete one entry, or **Clear history** to delete them all.',
          ),
        ],
      },
    ],
  },
  {
    title: 'Your account and safety',
    topics: [
      {
        id: 'account',
        title: 'Signing up and your password',
        summary: 'Create an account, confirm your email, and reset a forgotten password.',
        blocks: [
          heading('Create an account'),
          steps(
            'Enter your email and a password of at least 12 characters.',
            'Open the email we send you and press the button to confirm your address.',
            'You arrive at your dashboard.',
          ),
          text(
            'One email inbox can have two accounts: one with the plain address, and one with a `+` added, such as `name+test@example.com`.',
          ),
          heading('If you forget your password'),
          steps(
            'On the sign-in page, press **Forgot your password?**',
            'Enter your email and press **Send a reset link**.',
            'Open the email and choose a new password.',
          ),
          text('The reset link works once, for 30 minutes.'),
          tip('If an email does not arrive within a minute, look in your spam folder.'),
        ],
      },
      {
        id: 'two-step',
        title: 'Two-step sign-in',
        summary: 'After your password, a code sent to your email is also needed.',
        blocks: [
          steps(
            'Open **Settings**, find **Two-step sign-in** and press **Turn on**.',
            'Enter your password, then the 6-digit code from the email.',
            'Save the 8 backup codes somewhere safe. They are shown only once.',
          ),
          heading('Good to know'),
          list(
            'The emailed code works once, for 10 minutes.',
            'If an email does not arrive, use a backup code. Each one works once.',
          ),
          warning('Protect your email account too. Whoever controls it can receive your codes.'),
        ],
      },
      {
        id: 'safety',
        title: 'How your secrets are protected',
        summary: 'What is encrypted, what is hidden, and what you should still be careful with.',
        blocks: [
          list(
            'Your account password is never stored as readable text.',
            'Secret variables and saved passwords and keys are encrypted and not shown again.',
            'History does not keep headers or content.',
          ),
          warning(
            'A secret typed into the **Body** of a request is stored as written. Put it in a secret variable instead, and write the variable’s name in double curly brackets.',
          ),
        ],
      },
      {
        id: 'delete-account',
        title: 'Delete your account',
        summary: 'Remove your account and everything in it, permanently.',
        blocks: [
          steps(
            'Open **Settings** and find **Delete account**.',
            'Press **Delete my account…**.',
            'Enter your password and type `DELETE`.',
            'Press **Delete account permanently**.',
          ),
          warning('This cannot be undone.'),
        ],
      },
    ],
  },
  {
    title: 'When something goes wrong',
    topics: [
      {
        id: 'troubleshooting',
        title: 'Common problems',
        summary: 'What to try when a request or sign-in does not work.',
        blocks: [
          table(
            ['What you see', 'What to try'],
            [
              '“These variables need an environment”',
              'Choose an environment in the **Environment** list.',
            ],
            [
              '“This destination is not allowed”',
              'The address is private or on your own computer.',
            ],
            ['401 or 403', 'Check the **Auth** tab. The token or key may be wrong or out of date.'],
            ['404', 'Check the address for spelling mistakes.'],
            [
              'It takes too long',
              'Raise the waiting time in the request’s **Settings** tab, or try later.',
            ],
            ['“Sending requests is turned off”', 'Ask whoever runs this server.'],
            ['“Too many attempts”', 'Wait a few minutes and try again.'],
          ),
        ],
      },
    ],
  },
];

export const TOPICS: Topic[] = GROUPS.flatMap((group) => group.topics);

export const findTopic = (id: string | undefined) => TOPICS.find((topic) => topic.id === id);

/** Everything a topic says, without the marks, for searching. */
export function topicText(topic: Topic): string {
  const words = topic.blocks.flatMap((block) => {
    if (block.kind === 'steps' || block.kind === 'list') return block.items;
    if (block.kind === 'table') return [...block.head, ...block.rows.flat()];
    if (block.kind === 'example') return [block.label, block.code];
    return [block.text];
  });
  return [topic.title, topic.summary, ...words]
    .join(' ')
    .replace(/\*\*|`/g, '')
    .toLowerCase();
}
