/** CHANGELOG.md's release sections, newest first. The intro is for whoever edits the file, so it is left out. */
export const releaseSections = (changelog: string): string[] =>
  changelog.replace(/\r\n/g, "\n").split(/\n(?=## )/).filter((s) => s.startsWith("## "));
