const omittedTags = new Set([
  'script', 'meta', 'base', 'iframe', 'frame', 'frameset', 'object', 'embed', 'portal', 'fencedframe',
  'template', 'noscript', 'foreignobject', 'animate', 'animatemotion', 'animatetransform', 'set',
])

export function omitSnapshotElement(tag: string, id: string, type: string | null, studioUi: boolean): boolean {
  tag = tag.toLowerCase()
  return omittedTags.has(tag) || studioUi || id.startsWith('chameleon-theme-') ||
    (tag === 'input' && type?.toLowerCase() === 'hidden')
}

export function omitSnapshotAttribute(tag: string, name: string, value: string): boolean {
  name = name.toLowerCase()
  return name.startsWith('on') || name.startsWith('data-chameleon-') ||
    /^data-.*(?:token|secret|password|nonce|credential)/.test(name) ||
    /^(?:action|formaction|ping|srcdoc|nonce|download|target|autofocus|autoplay|integrity|attributionsrc|referrerpolicy)$/.test(name) ||
    ((tag === 'a' || tag === 'area') && name === 'href' && !value.startsWith('#')) ||
    (tag === 'input' && name === 'value')
}
