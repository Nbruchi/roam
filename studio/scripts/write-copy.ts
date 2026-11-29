/**
 * Rewrites each stay's description and surroundings from its own facts with Agent Actions, then
 * checks the copy invents nothing before writing it as a draft. Published stays are never touched;
 * publish passing drafts afterwards (see the copy report).
 *
 *   cd studio && npx sanity exec scripts/write-copy.ts --with-user-token
 *   cd studio && npx sanity exec scripts/write-copy.ts --with-user-token -- --slug=<slug> --dry-run
 *   cd studio && npx sanity exec scripts/write-copy.ts --with-user-token -- --slugs=<a>,<b>,<c>
 *
 * How it stays grounded:
 *   1. Write: Prompt (no source document) sees only a JSON payload of typed fields, facts, and vibe.
 *      The old copy is never sent.
 *   2. Code check: amenity, pet, and number mentions must be backed by the payload. Lengths fit.
 *   3. Claim check: a second Prompt lists every claim in the copy and marks each supported or not.
 *   A failing stay is rewritten once with its unsupported claims banned, then checked again.
 */
import {mkdirSync, writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'

import {getCliClient} from 'sanity/cli'

import {AMENITY_OPTIONS} from '../schemaTypes/shared/options'

const client = getCliClient({apiVersion: '2026-11-01'})
const agent = client.withConfig({apiVersion: 'vX'})

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const onlySlug = args.find((a) => a.startsWith('--slug='))?.slice('--slug='.length)
// --slugs=a,b,c writes only those stays (a batch); the report is copy-report-batch.json.
const onlySlugs = args.find((a) => a.startsWith('--slugs='))?.slice('--slugs='.length).split(',').filter(Boolean)

const LIMITS = {description: [80, 700], surroundings: [0, 500]} as const

type Stay = {
  _id: string
  slug: string
  title: string
  type: string
  place: string
  maxGuests: number
  bedrooms: number
  beds: number
  bathrooms: number
  petsAllowed: boolean
  amenities: string[]
  facts: string[]
  vibe: string[]
  description: string
  surroundings: string
}

type Copy = {description: string; surroundings: string}
type Claim = {claim: string; supported: boolean; source: string | null}
type Attempt = {copy: Copy; findings: string[]; unsupported: Claim[]; claims: Claim[]}

const LABEL = Object.fromEntries(AMENITY_OPTIONS.map((a) => [a.value, a.title]))

/** Everything the copy may draw on. Deliberately excludes the current description and surroundings. */
const payload = (s: Stay) => ({
  name: s.title,
  type: s.type,
  place: s.place,
  sleeps: s.maxGuests,
  bedrooms: s.bedrooms,
  beds: s.beds,
  bathrooms: s.bathrooms,
  petsAllowed: s.petsAllowed,
  amenities: s.amenities.map((a) => LABEL[a] ?? a),
  facts: s.facts,
  toneWords: s.vibe,
})

// ---------- 1. Write ----------

async function write(s: Stay, banned: string[]): Promise<Copy> {
  const res = await agent.agent.action.prompt({
    instruction: `You write listing copy for a vacation rental app. Use ONLY the information in $stay.

Rules:
- Every statement must come from "facts", "amenities", the room and guest counts, "petsAllowed", "type", or "place". If something is not stated there, leave it out.
- Do not add distances, times, numbers, materials, features, views, neighbors, activities, or place names that are not in the input. Rephrasing is fine; new details are not.
- "toneWords" set the mood only. They are not features.
- Do not mention price, fees, rules, the host, or booking.
- Plain, warm, specific English. No exclamation marks.
- Lead with what makes the place special (the facts), not with counts. Mention guest or room counts at most once, briefly, and skip them if they don't help.
- "description": 2 to 4 sentences about the place itself, 120 to 600 characters.
- "surroundings": 1 to 3 sentences about what is nearby and the setting, at most 450 characters.
${banned.length ? `- These claims were not supported last time. Do not make them again: $banned` : ''}

Respond in JSON with exactly this shape: {"description": "...", "surroundings": "..."}`,
    instructionParams: {
      stay: {type: 'constant', value: JSON.stringify(payload(s))},
      ...(banned.length ? {banned: {type: 'constant', value: JSON.stringify(banned)}} : {}),
    },
    format: 'json',
    temperature: 0.3,
  })
  const copy = res as Partial<Copy>
  if (typeof copy?.description !== 'string' || typeof copy?.surroundings !== 'string') {
    throw new Error(`${s.slug}: write returned an unexpected shape: ${JSON.stringify(res)}`)
  }
  return {description: copy.description.trim(), surroundings: copy.surroundings.trim()}
}

// ---------- 2. Code check ----------

/** Words that name an amenity. Mirrors src/lib/search/parse.ts plus the view keys. */
const AMENITY_WORDS: Record<string, RegExp> = {
  hotTub: /\b(hot ?tubs?|jacuzzis?|spa)\b/,
  pool: /\b(pools?|swimming pool)\b/,
  oceanView: /\b(ocean|sea) ?views?\b/,
  fireplace: /\b(fireplaces?|wood ?stoves?|hearth)\b/,
  wifi: /\b(wi-?fi|internet)\b/,
  kitchen: /\b(kitchens?)\b/,
  parking: /\b(parking|garage)\b/,
  workspace: /\b(workspace|desk)\b/,
  ac: /\b(a\/?c|air ?con(ditioning)?)\b/,
  firePit: /\b(fire ?pits?)\b/,
  beachAccess: /\b(beach access|private beach)\b/,
  forestView: /\bforest views?\b/,
  mountainView: /\bmountain views?\b/,
  lakeView: /\blake views?\b/,
}
const PET_WORDS = /\b(pets?|dogs?|cats?|pet-friendly|puppy|puppies)\b/

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100,
  single: 1, couple: 2, pair: 2, dozen: 12, half: 0.5,
}

const numbersIn = (text: string): number[] => {
  const lower = text.toLowerCase()
  const digits = [...lower.matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]))
  const words = [...lower.matchAll(/\b[a-z]+\b/g)]
    .map((m) => NUMBER_WORDS[m[0]])
    .filter((n): n is number => n !== undefined)
  return [...digits, ...words]
}

function codeCheck(s: Stay, copy: Copy): string[] {
  const findings: string[] = []
  const text = `${copy.description} ${copy.surroundings}`.toLowerCase()
  const factsText = s.facts.join(' ').toLowerCase()

  for (const [key, re] of Object.entries(AMENITY_WORDS)) {
    const hit = text.match(re)
    // Allowed when the stay has the amenity or a fact says it in words.
    if (hit && !s.amenities.includes(key) && !re.test(factsText)) {
      findings.push(`mentions "${hit[0]}" but the stay has no ${LABEL[key]}`)
    }
  }

  if (!s.petsAllowed) {
    const hit = text.match(PET_WORDS)
    if (hit) findings.push(`mentions "${hit[0]}" but pets aren't allowed`)
  }

  const allowed = new Set([
    ...numbersIn(factsText),
    ...numbersIn(s.title),
    s.maxGuests,
    s.bedrooms,
    s.beds,
    s.bathrooms,
  ])
  const extra = [...new Set(numbersIn(text))].filter((n) => !allowed.has(n))
  if (extra.length) findings.push(`uses numbers not in the facts: ${extra.join(', ')}`)

  for (const field of ['description', 'surroundings'] as const) {
    const [min, max] = LIMITS[field]
    const len = copy[field].length
    if (len < min || len > max) findings.push(`${field} is ${len} chars (allowed ${min}–${max})`)
  }
  if (/!/.test(text)) findings.push('uses an exclamation mark')
  return findings
}

// ---------- 3. Claim check ----------

async function claimCheck(s: Stay, copy: Copy): Promise<Claim[]> {
  const res = await agent.agent.action.prompt({
    instruction: `You are a strict fact checker for vacation rental listings.

FACTS (the only source of truth): $stay
COPY to check: $copy

Split COPY into every individual factual claim: features, rooms, materials, views, distances, times, nearby places, activities, and who it suits.
For each claim, set "supported" to true only if FACTS state it or it is a plain rephrasing of something FACTS state. Words from "toneWords" (like quiet or cozy) count as supported when used for mood. Anything else, including reasonable guesses, is unsupported.
Set "source" to the exact FACTS item or field that supports it, or null.

Respond in JSON with exactly this shape: {"claims": [{"claim": "...", "supported": true, "source": "..."}]}`,
    instructionParams: {
      stay: {type: 'constant', value: JSON.stringify(payload(s))},
      copy: {type: 'constant', value: JSON.stringify(copy)},
    },
    format: 'json',
    temperature: 0,
  })
  const claims = (res as {claims?: Claim[]})?.claims
  if (!Array.isArray(claims) || claims.length === 0) {
    throw new Error(`${s.slug}: claim check returned no claims: ${JSON.stringify(res)}`)
  }
  return claims
}

// ---------- Run ----------

async function attempt(s: Stay, banned: string[]): Promise<Attempt> {
  const copy = await write(s, banned)
  const findings = codeCheck(s, copy)
  const claims = await claimCheck(s, copy)
  return {copy, findings, claims, unsupported: claims.filter((c) => !c.supported)}
}

const passed = (a: Attempt) => a.findings.length === 0 && a.unsupported.length === 0

async function writeDraft(s: Stay, copy: Copy) {
  const doc = await client.getDocument(s._id)
  if (!doc) throw new Error(`${s.slug}: published document disappeared`)
  const {_rev, _createdAt, _updatedAt, ...rest} = doc
  void _rev
  void _createdAt
  void _updatedAt
  await client.createOrReplace({...rest, _id: `drafts.${s._id}`, ...copy})
}

async function main() {
  const {projectId, dataset} = client.config()
  console.log(`Writing copy in ${projectId}/${dataset}${dryRun ? ' (dry run: no drafts)' : ''}\n`)

  const stays = await client.fetch<Stay[]>(
    `*[_type == "property" && !(_id in path("drafts.**")) && (!defined($slug) || slug.current == $slug) && (!defined($slugs) || slug.current in $slugs)]
      | order(slug.current asc){
        _id, "slug": slug.current, title, "type": propertyType,
        "place": location.city + ", " + location.state,
        maxGuests, bedrooms, beds, bathrooms, petsAllowed, amenities, facts, vibe,
        description, surroundings
      }`,
    {slug: onlySlug ?? null, slugs: onlySlugs ?? null},
  )
  if (!stays.length) throw new Error(onlySlug ? `No published stay with slug "${onlySlug}"` : 'No stays found')

  const report = []
  for (const s of stays) {
    process.stdout.write(`${s.slug.padEnd(34)} `)
    let a = await attempt(s, [])
    let tries = 1
    if (!passed(a)) {
      const banned = [...a.unsupported.map((c) => c.claim), ...a.findings]
      a = await attempt(s, banned)
      tries = 2
    }
    const ok = passed(a)
    if (!dryRun) await writeDraft(s, a.copy)
    console.log(`${ok ? 'PASS' : 'FAIL'} (${tries} ${tries === 1 ? 'try' : 'tries'})`)
    if (!ok) {
      for (const f of a.findings) console.log(`    code:  ${f}`)
      for (const c of a.unsupported) console.log(`    claim: ${c.claim}`)
    }
    report.push({
      slug: s.slug,
      id: s._id,
      passed: ok,
      tries,
      findings: a.findings,
      unsupported: a.unsupported,
      claims: a.claims,
      facts: s.facts,
      old: {description: s.description, surroundings: s.surroundings},
      new: a.copy,
    })
  }

  // Run from studio/, so this lands in studio/scripts/out (gitignored).
  const out = join(process.cwd(), 'scripts', 'out', onlySlug ? `copy-report-${onlySlug}.json` : onlySlugs ? 'copy-report-batch.json' : 'copy-report.json')
  mkdirSync(dirname(out), {recursive: true})
  writeFileSync(out, JSON.stringify(report, null, 2))

  const passes = report.filter((r) => r.passed).length
  console.log(`\n${passes} passed, ${report.length - passes} failed. Report: ${out}`)
  console.log(dryRun ? 'Dry run: no drafts written.' : 'Drafts written for every stay. Publish only the passes.')
}

main().catch((err) => {
  const status = (err as {statusCode?: number})?.statusCode
  if (status === 403) console.error('Agent Actions returned 403: AI features may be off for this organization.')
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
