# MURMUR

A market-pulse dashboard for students and young professionals: what the market did, why it likely
moved, and what people are talking about, from two automatic snapshots a day.

**For research and informational purposes only. Not investment advice. Social signal measures
attention, not direction.**

Status: Phase 0 (setup). The full README with architecture and screenshots arrives in Phase 3.

## Run the source checks

```bash
npm install
cp .env.example .env      # then add your keys; .env is git-ignored
npm run smoke             # every source, one short real result each
npm run smoke:fred        # or one source at a time
npm run check:secrets     # confirms no key is in the files or the git history
```

See [docs/SOURCES.md](docs/SOURCES.md) for what each source provides, its free limits, and its terms.
