import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './repo.mjs';

const source = fs.readFileSync(new URL('page/faces.mjs', root), 'utf8');
const part = source.slice(source.indexOf('  const scrapeSite ='), source.indexOf('  async function resolveMatch('));
const load = new Function('SCRAPE_PERFORMER', 'CREATE_PERFORMER', `${part}; return createPerformer;`);
const createPerformer = load('scrape', 'create');

const stashIds = [{ endpoint: 'https://a.example/graphql', stash_id: '1' }, { endpoint: 'https://b.example/graphql', stash_id: '2' }];
const match = { name: 'Ann Rose', image_url: 'shown.jpg', stash_ids: stashIds };
const basic = { name: 'Ann Rose', disambiguation: undefined, image: 'shown.jpg', stash_ids: stashIds };

function fakeClient({ scraped, rejects = () => false }) {
  const created = [];
  return {
    created,
    query: async ({ variables }) => {
      const found = scraped[variables.id];
      if (found instanceof Error) throw found;
      return { data: { scrapeSinglePerformer: found ? [{ remote_site_id: variables.id, ...found }] : [] } };
    },
    mutate: async ({ variables: { input } }) => {
      created.push(input);
      if (rejects(input)) throw new Error('refused');
      return { data: { performerCreate: { id: '9', name: input.name } } };
    },
  };
}

describe('GIFs page new performers', () => {
  it('creates them with what the stash-boxes know', async () => {
    const client = fakeClient({ scraped: {
      1: { gender: 'Female', birthdate: '1990-02-03', height: '170', country: 'SE', circumcised: null, aliases: 'Annie, ann rose, AR', urls: ['https://x.example/ann'], tags: [{ stored_id: '4' }, { stored_id: null }], details: '' },
      2: { gender: 'MALE', weight: '55', penis_length: '', aliases: 'annie, Rosie', urls: ['https://x.example/ann', 'https://y.example/ann'], tags: null },
    } });
    const result = await createPerformer(client, match, stashIds);
    assert.equal(result.bare, undefined);
    assert.deepEqual(client.created, [{
      ...basic, gender: 'FEMALE', birthdate: '1990-02-03', height_cm: 170, weight: 55, country: 'SE',
      alias_list: ['annie', 'AR', 'Rosie'], urls: ['https://x.example/ann', 'https://y.example/ann'], tag_ids: ['4'],
    }]);
  });

  it('creates them with name and picture when nothing can be fetched', async () => {
    const client = fakeClient({ scraped: { 1: new Error('down') } });
    const result = await createPerformer(client, match, stashIds);
    assert.equal(result.bare, true);
    assert.deepEqual(client.created, [basic]);
  });

  it('falls back to name and picture when Stash refuses the details', async (t) => {
    t.mock.method(console, 'warn', () => {});
    const client = fakeClient({ scraped: { 1: { birthdate: 'unknown' } }, rejects: (input) => 'birthdate' in input });
    const result = await createPerformer(client, match, stashIds);
    assert.equal(result.bare, true);
    assert.deepEqual(client.created.at(-1), basic);
  });
});
