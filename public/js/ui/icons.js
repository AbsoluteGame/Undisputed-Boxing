const PATHS = {
  solo: `<path d='M7 12V7a3 3 0 0 1 6 0v1h2a4 4 0 0 1 4 4v2a5 5 0 0 1-5 5h-3a4 4 0 0 1-4-4z'/><path d='M8 21h8'/>`,
  multi: `<circle cx='9' cy='8' r='3'/><circle cx='17' cy='9' r='2.5'/><path d='M3 20a6 6 0 0 1 12 0M15 15a5 5 0 0 1 6 5'/>`,
  training: `<path d='M12 2v4'/><rect x='8' y='6' width='8' height='14' rx='3'/><path d='M8 11h8'/>`,
  character: `<circle cx='12' cy='8' r='4'/><path d='M4 21a8 8 0 0 1 16 0'/>`,
  settings: `<circle cx='12' cy='12' r='3.5'/><path d='M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1'/>`,
  leave: `<path d='M9 4H5v16h4M14 8l4 4-4 4M18 12H9'/>`
};

export const icon = name => `<svg class='ico' viewBox='0 0 24 24' aria-hidden='true'>${PATHS[name] || ''}</svg>`;
