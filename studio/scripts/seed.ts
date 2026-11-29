/**
 * Seeds Roam's content. Safe to rerun: documents are matched by slug (or the singleton id),
 * changed ones are patched, identical ones are skipped, and photos already uploaded are reused.
 * A stay's description and surroundings are only set when it's created; write-copy.ts owns them.
 *
 *   cd studio && npx sanity exec scripts/seed.ts --with-user-token
 *   cd studio && npx sanity exec scripts/seed.ts --with-user-token -- --dry-run
 */
import {getCliClient} from 'sanity/cli'

import {FACTS as BASE_FACTS} from './seed-facts'
import {MORE_FACTS, moreStays} from './seed-stays'
import {
  allowedScenes,
  bookingSettings,
  cancellationPolicies,
  hostPhoto,
  hosts,
  photo,
  policies,
  stays as baseStays,
} from './seed-data'

const FACTS: Record<string, string[]> = {...BASE_FACTS, ...MORE_FACTS}
const stays = [...baseStays, ...moreStays]

const client = getCliClient({apiVersion: '2026-11-01'})
const dryRun = process.argv.includes('--dry-run')

type Fields = Record<string, unknown>
type Counts = {created: number; updated: number; unchanged: number}

const ref = (_ref: string) => ({_type: 'reference', _ref})
const slug = (current: string) => ({_type: 'slug', current})

// ---------- Photos ----------

/** Unsplash photo id from its URL, used as the asset's source id for reuse across runs. */
const sourceId = (url: string) => new URL(url).pathname.replace(/^\/photo-/, '')

const assetCache = new Map<string, string>()

async function checkUrls(urls: string[]) {
  const bad: string[] = []
  const head = (url: string) => fetch(url, {method: 'HEAD'}).catch(() => null)
  const queue = [...urls]
  // 8 at a time with one retry: bursts of 100+ requests get dropped as network errors.
  await Promise.all(
    Array.from({length: 8}, async () => {
      for (let url = queue.shift(); url; url = queue.shift()) {
        const res = (await head(url)) ?? (await head(url))
        if (!res?.ok) bad.push(`${res?.status ?? 'network error'} ${url}`)
      }
    }),
  )
  if (bad.length) {
    throw new Error(`These photo URLs don't load, so nothing was written:\n${bad.join('\n')}`)
  }
}

async function assetFor(url: string, filename: string): Promise<string> {
  const id = sourceId(url)
  const cached = assetCache.get(id)
  if (cached) return cached
  const existing = await client.fetch<string | null>(
    `*[_type == "sanity.imageAsset" && source.name == "unsplash" && source.id == $id][0]._id`,
    {id},
  )
  if (existing) {
    assetCache.set(id, existing)
    return existing
  }
  if (dryRun) return `image-dry-run-${id}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Photo download failed (${res.status}): ${url}`)
  const asset = await client.assets.upload('image', Buffer.from(await res.arrayBuffer()), {
    filename: `${filename}.jpg`,
    source: {name: 'unsplash', id, url},
  })
  assetCache.set(id, asset._id)
  return asset._id
}

const image = async (url: string, alt: string, filename: string, key?: string) => {
  const assetId = await assetFor(url, filename)
  return {
    _type: 'image',
    ...(key ? {_key: key} : {}),
    asset: ref(assetId),
    alt,
  }
}

// ---------- Upsert ----------

/** Stable comparison: key order doesn't matter. */
const canonical = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(canonical)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.entries(value as Fields)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => [k, canonical(v)]),
        )
      : value

const same = (a: unknown, b: unknown) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b))

/**
 * Upserts documents of one type in a single transaction, matched by slug (or a fixed id for
 * singletons). `createOnly` fields are written when a document is created and never touched after,
 * so generated copy survives reruns. Returns slug → _id for building references.
 */
async function upsert(
  type: string,
  docs: {match: {slug: string} | {id: string}; fields: Fields; createOnly?: Fields}[],
): Promise<{ids: Map<string, string>; counts: Counts}> {
  const counts: Counts = {created: 0, updated: 0, unchanged: 0}
  const ids = new Map<string, string>()
  const keys = [...new Set(docs.flatMap((d) => Object.keys(d.fields)))]
  const tx = client.transaction()

  for (const {match, fields, createOnly = {}} of docs) {
    const existing = await client.fetch<Fields | null>(
      'id' in match
        ? `*[_id == $id][0]{_id, ${keys.join(', ')}}`
        : `*[_type == $type && slug.current == $slug && !(_id in path("drafts.**"))][0]{_id, ${keys.join(', ')}}`,
      'id' in match ? {id: match.id} : {type, slug: match.slug},
    )
    const label = 'id' in match ? match.id : match.slug

    if (!existing) {
      counts.created++
      if ('id' in match) {
        tx.createIfNotExists({_id: match.id, _type: type, ...fields})
        ids.set(label, match.id)
      } else {
        // Sanity generates the _id; read it back after commit.
        tx.create({_type: type, ...createOnly, ...fields})
      }
      continue
    }

    ids.set(label, existing._id as string)
    const {_id, ...current} = existing
    const changed = Object.keys(fields).some((k) => !same(current[k] ?? null, fields[k] ?? null))
    if (changed) {
      counts.updated++
      tx.patch(_id as string, (p) => p.set(fields))
    } else {
      counts.unchanged++
    }
  }

  if (!dryRun && (counts.created || counts.updated)) await tx.commit()

  // Resolve generated ids for documents created in this run.
  if (!dryRun) {
    const missing = docs.filter((d) => 'slug' in d.match && !ids.has(d.match.slug))
    if (missing.length) {
      const rows = await client.fetch<{_id: string; slug: string}[]>(
        `*[_type == $type && slug.current in $slugs && !(_id in path("drafts.**"))]{_id, "slug": slug.current}`,
        {type, slugs: missing.map((d) => (d.match as {slug: string}).slug)},
      )
      for (const r of rows) ids.set(r.slug, r._id)
    }
  } else {
    for (const d of docs) if ('slug' in d.match && !ids.has(d.match.slug)) ids.set(d.match.slug, `dry-run.${d.match.slug}`)
  }

  console.log(
    `${type.padEnd(20)} created ${counts.created}, updated ${counts.updated}, unchanged ${counts.unchanged}`,
  )
  return {ids, counts}
}

// ---------- Run ----------

async function main() {
  const { projectId, dataset } = client.config()
  console.log(`Seeding ${projectId}/${dataset}${dryRun ? ' (dry run, nothing is written)' : ''}\n`)

  // Same rules as the schema, checked up front so a bad entry never half-writes.
  const problems = stays.flatMap((s) => {
    const p: string[] = []
    const bad = s.highlights.filter((h) => (h === 'pets' ? !s.petsAllowed : !s.amenities.includes(h)))
    if (bad.length) p.push(`highlights not offered: ${bad.join(', ')}`)
    if (s.highlights.length < 2 || s.highlights.length > 4) p.push('needs 2 to 4 highlights')
    if (s.description.length < 80 || s.description.length > 700) p.push(`description is ${s.description.length} chars`)
    if (s.vibe.length < 3 || s.vibe.length > 8) p.push('needs 3 to 8 vibe words')
    const scenes = allowedScenes(s)
    const off = s.photos.filter((n) => !scenes.includes(photo(n).scene))
    if (off.length) p.push(`photos outside its scenes (${scenes.join(', ')}): ${off.map((n) => `${n} [${photo(n).scene}]`).join(', ')}`)
    if (s.photos.length < 4 || s.photos.length > 6) p.push(`has ${s.photos.length} photos (4 to 6)`)
    if (new Set(s.photos).size !== s.photos.length) p.push('repeats a photo')
    const facts = FACTS[s.slug]
    if (!facts) p.push('has no facts')
    else {
      if (facts.length < 3 || facts.length > 12) p.push(`has ${facts.length} facts (3 to 12)`)
      const long = facts.filter((f) => f.length < 3 || f.length > 80)
      if (long.length) p.push(`facts outside 3 to 80 chars: ${long.join(' | ')}`)
      if (new Set(facts).size !== facts.length) p.push('duplicate facts')
    }
    return p.map((msg) => `${s.slug}: ${msg}`)
  })
  const slugs = stays.map((s) => s.slug)
  if (new Set(slugs).size !== slugs.length) problems.push('duplicate stay slugs')
  if (problems.length) throw new Error(`Seed data is invalid:\n${problems.join('\n')}`)

  const photoUrls = [
    ...new Set([
      ...stays.flatMap((s) => s.photos.map((p) => photo(p).url)),
      ...hosts.map((h) => hostPhoto(h.photo)),
    ]),
  ]
  console.log(`Checking ${photoUrls.length} photo URLs…`)
  await checkUrls(photoUrls)

  const policyIds = (
    await upsert(
      'cancellationPolicy',
      cancellationPolicies.map(({slug: s, ...rest}) => ({match: {slug: s}, fields: {slug: slug(s), ...rest}})),
    )
  ).ids

  await upsert(
    'policy',
    policies.map(({slug: s, ...rest}) => ({match: {slug: s}, fields: {slug: slug(s), ...rest}})),
  )

  await upsert('bookingSettings', [{match: {id: 'bookingSettings'}, fields: bookingSettings}])

  const hostDocs = []
  for (const h of hosts) {
    hostDocs.push({
      match: {slug: h.slug},
      fields: {
        name: h.name,
        slug: slug(h.slug),
        photo: await image(hostPhoto(h.photo), `${h.name}, host on Roam`, `host-${h.slug}`),
        isSuperhost: h.isSuperhost,
        joinedYear: h.joinedYear,
        bio: h.bio,
      },
    })
  }
  const hostIds = (await upsert('host', hostDocs)).ids

  const stayDocs = []
  for (const s of stays) {
    const photos = []
    for (const [i, name] of s.photos.entries()) {
      const p = photo(name)
      photos.push(await image(p.url, p.alt, `${s.slug}-${i + 1}`, `photo-${sourceId(p.url)}`))
    }
    const hostId = hostIds.get(s.host)
    const policyId = policyIds.get(s.cancellationPolicy)
    if (!hostId || !policyId) throw new Error(`${s.slug}: missing host or cancellation policy`)

    stayDocs.push({
      match: {slug: s.slug},
      fields: {
        title: s.title,
        slug: slug(s.slug),
        propertyType: s.propertyType,
        location: {city: s.city, state: s.state},
        pricePerNight: s.pricePerNight,
        cleaningFee: s.cleaningFee,
        host: ref(hostId),
        maxGuests: s.maxGuests,
        bedrooms: s.bedrooms,
        beds: s.beds,
        bathrooms: s.bathrooms,
        petsAllowed: s.petsAllowed,
        amenities: s.amenities,
        highlights: s.highlights,
        rating: s.rating,
        reviewCount: s.reviewCount,
        vibe: s.vibe,
        facts: FACTS[s.slug],
        photos,
        cancellationPolicy: ref(policyId),
        houseRules: s.houseRules,
      },
      // Seeded once; scripts/write-copy.ts owns these after that.
      createOnly: {description: s.description, surroundings: s.surroundings},
    })
  }
  await upsert('property', stayDocs)

  console.log('\nDone.')
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
