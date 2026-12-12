import { getStashBaseUrl } from './baseUrl.js';

export function stashNetPageUrl(): string {
  return `${getStashBaseUrl()}/plugins/stashnet`;
}

export function stashNetLink(label = 'StashNet'): HTMLAnchorElement {
  const link = document.createElement('a');
  link.href = stashNetPageUrl();
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = label;
  link.className = 'sg-stashnet-link';
  link.style.cssText = 'color:inherit;text-decoration:underline;pointer-events:auto;';
  link.addEventListener('click', (e) => e.stopPropagation());
  return link;
}

export function linkStashNet(root: Node): void {
  const url = stashNetPageUrl();
  const pattern = new RegExp(`${url.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)}|StashNet`, 'g');
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => node.parentElement?.closest('a, button, script, style') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  for (const node of nodes) {
    const text = node.data;
    if (!pattern.test(text)) continue;
    pattern.lastIndex = 0;
    const parts: Array<string | Node> = [];
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      parts.push(text.slice(last, match.index), stashNetLink(match[0]));
      last = match.index + match[0].length;
    }
    parts.push(text.slice(last));
    node.replaceWith(...parts.filter((p) => p !== ''));
  }
}

export function setTextWithStashNetLink(element: HTMLElement, message: string): void {
  element.textContent = message;
  linkStashNet(element);
}
