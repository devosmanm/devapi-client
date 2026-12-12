import type { WelcomeIconName } from './icons';

/**
 * Everything the public welcome page says, in one place so the words can be reviewed without
 * reading the markup. Each claim matches something the app does today. The trial is described
 * as "when enabled" because it only exists on a deployment that turns it on
 * (`EXECUTION_TRIAL_ENABLED`); nothing here promises access to localhost or private networks.
 * Text in `backticks` is shown in the code font.
 */

export const navLinks = [
  { href: '#why', label: 'Why' },
  { href: '#migrate', label: 'Migration' },
  { href: '#tools', label: 'Features' },
  { href: '#included', label: 'What’s included' },
  { href: '#safety', label: 'Safety' },
  { href: '#faq', label: 'Questions' },
] as const;

export const whyCards: ReadonlyArray<{
  icon: WelcomeIconName;
  title: string;
  problem: string;
  fix: string;
}> = [
  {
    icon: 'folder',
    title: 'Scattered requests',
    problem: 'Requests live in notes, chats and old tabs.',
    fix: 'Collections and folders keep a project’s requests in one searchable place.',
  },
  {
    icon: 'layers',
    title: 'Hand-edited addresses',
    problem: 'Every environment means editing addresses by hand.',
    fix: 'Write it once with variables, then pick development or production from a list.',
  },
  {
    icon: 'check-circle',
    title: 'Checking by eye',
    problem: 'Answers are read by eye, every time.',
    fix: 'Checks record what a good answer is. A run shows what passed and what failed.',
  },
  {
    icon: 'lock',
    title: 'Pasted tokens',
    problem: 'Tokens end up pasted where they should not be.',
    fix: 'Secrets are encrypted, shown masked, and never sent back to your browser.',
  },
];

export const migrationSteps = [
  {
    title: 'Export',
    text: 'In Postman, export your collection as Collection v2.1. You get a `.json` file.',
  },
  { title: 'Import', text: 'Choose Import from Postman in the app and pick the file.' },
  {
    title: 'Review',
    text: 'See how many requests came across, which variables you still need to create, and what was left out.',
  },
] as const;

export const migrationFacts = [
  'Files up to 5 MB',
  'Folders and requests',
  'Variables listed for you to create',
  'Scripts are never run or saved',
  'cURL commands too',
] as const;

export const includedGroups: ReadonlyArray<{
  group: string;
  rows: ReadonlyArray<{ feature: string; detail: string }>;
}> = [
  {
    group: 'Build and send',
    rows: [
      {
        feature: 'Request builder',
        detail:
          'Common methods, query parameters, headers, body types and authentication in one form.',
      },
      {
        feature: 'Readable answers',
        detail: 'Status, time and size, with the body laid out so it is easy to read.',
      },
      {
        feature: 'Trial of Send',
        detail:
          'Where the deployment enables it: up to 20 requests a day in a 15-minute window, renewed daily, approved practice sites only. Redirects are not followed.',
      },
    ],
  },
  {
    group: 'Organise',
    rows: [
      {
        feature: 'Collections and folders',
        detail: 'Saved requests in a tree you can search, opened in tabs.',
      },
      {
        feature: 'Environments and variables',
        detail:
          'Use variables in any request, switch environments from a list, and pass a value from one answer into the next request.',
      },
      {
        feature: 'Import',
        detail:
          'Postman Collection v2.1 files (up to 5 MB) and cURL commands, reviewed before anything is sent.',
      },
      { feature: 'History', detail: 'Look back at what you sent earlier.' },
    ],
  },
  {
    group: 'Check and run',
    rows: [
      {
        feature: 'Checks',
        detail: 'Status, header, body-value and response-time checks on each saved request.',
      },
      {
        feature: 'Collection runner',
        detail: 'Run a collection or folder in order, with pass and fail for each request.',
      },
    ],
  },
  {
    group: 'Keep it safe',
    rows: [
      {
        feature: 'Secrets',
        detail: 'Encrypted when stored, shown masked, and never sent back to your browser.',
      },
      {
        feature: 'Sign-in',
        detail: 'Email confirmation and, when two-step sign-in is enabled, a code sent by email.',
      },
      {
        feature: 'Built-in help',
        detail: 'Plain-language topics inside the app, next to what you are doing.',
      },
    ],
  },
];

export const safetyCards: ReadonlyArray<{ icon: WelcomeIconName; title: string; text: string }> = [
  {
    icon: 'lock',
    title: 'Secrets stay secret',
    text: 'Saved tokens and secret variables are encrypted, shown masked, and never sent back to your browser.',
  },
  {
    icon: 'shield',
    title: 'Not an open proxy',
    text: 'Requests to private networks, your own machine and cloud metadata addresses are blocked. Size, time and speed are limited.',
  },
  {
    icon: 'user',
    title: 'Your work is yours',
    text: 'Every workspace is private to its owner, and that is checked on the server, not only hidden in the page.',
  },
];

export const publicApiNote =
  'Requests are sent from our server, so they can reach APIs on the public internet. APIs on `localhost` or inside a private network cannot be reached.';

export const faqItems = [
  {
    id: 'trial',
    question: 'What can I try during the trial?',
    answer:
      'When the trial is enabled for a deployment, an account can send up to 20 requests a day, in a 15-minute window that starts with its first request of the day, to approved practice sites: `jsonplaceholder.typicode.com`, `httpbin.org` and `postman-echo.com`. The allowance starts again the next day at 00:00 UTC. Redirects are not followed in the trial.',
  },
  {
    id: 'email',
    question: 'Why do I have to confirm my email address?',
    answer:
      'It shows the address is yours and lets the app send password-reset links and sign-in codes. You confirm it once, with a link emailed to you, where the deployment sends email.',
  },
  {
    id: 'local',
    question: 'Can I test an API on my own computer?',
    answer:
      'No. Requests leave from our server, so `localhost` and private networks are out of reach on purpose. This keeps the service from being used to probe other people’s networks.',
  },
  {
    id: 'postman',
    question: 'Do my Postman scripts come across?',
    answer:
      'No. Collections, folders and requests are imported, but scripts inside a Postman file are never run or saved. The import review lists the variables you still need to create and anything that was left out.',
  },
  {
    id: 'secrets',
    question: 'Where are my tokens and passwords kept?',
    answer:
      'Secret values are encrypted before they are stored and are shown masked. After you save one, the app never shows it again; you can replace it.',
  },
] as const;

export const trialFacts = [
  '20 requests a day',
  '15-minute window',
  'Approved practice APIs',
] as const;

export const footerColumns = [
  {
    heading: 'Product',
    links: [
      { href: '#tools', label: 'Features' },
      { href: '#migrate', label: 'Migration' },
      { href: '#included', label: 'What’s included' },
    ],
  },
  {
    heading: 'Trust',
    links: [
      { href: '#safety', label: 'Safety' },
      { href: '#faq', label: 'Questions' },
    ],
  },
] as const;
