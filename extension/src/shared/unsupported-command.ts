const source = '(?:(?:the|all) )?(?:vocals?|voices?|singing|instrumental(?:s| tracks?)?|instruments?|drums?|beats?|bass)';
const vocal = '(?:(?:the|all) )?(?:vocals?|voices?|singing)';
const isolationRequest = new RegExp('^(?:(?:can|could|would) you )?(?:'
  + '(?:isolate|extract|separate) (?:just |only )?' + source
  + '|(?:remove|strip out|mute) ' + vocal
  + '|(?:(?:play|give me) )?(?:(?:just|only) ' + source + '|' + source + ' only)'
  + '|(?:the )?(?:vocals?|instrumental)|play (?:the )?instrumental)$');

export const isolationNotice = 'Vocal and instrument isolation are currently unsupported.';

// Handle standalone requests locally. Mixed instructions go to the interpreter so it can preserve supported changes.
export function unsupportedIsolation(input: string): boolean {
  const phrase = input.toLowerCase().trim().replace(/[.!?]+$/, '').replaceAll('-only', ' only')
    .replace(/^please\s+/, '').replace(/\s+please$/, '');
  return isolationRequest.test(phrase);
}
