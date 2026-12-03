import { items, type Language, type VocabularyPack } from '../types'
import { meta } from './meta'
import { parseSnippets } from '../snippets'
import { yaml } from '../yaml'
import { composePack as yamlComposePack } from '../yaml/completions'
import raw from './snippets.txt?raw'

/**
 * The Compose Specification's keys and common values, always on in this track.
 * It replaces YAML's smaller Compose pack, which every Compose file would switch on
 * too, so no key is suggested twice. Names checked against the specification
 * (compose-spec/compose-spec, spec.md).
 */
const composePack: VocabularyPack = {
  name: 'Docker Compose',
  globals: [
    ...items(
      'name services image build context dockerfile target args ports expose volumes environment env_file depends_on condition required restart networks aliases command entrypoint healthcheck test interval timeout retries start_period secrets configs file external profiles develop watch action path ignore deploy replicas resources limits reservations cpus memory labels container_name working_dir user network_mode extra_hosts logging driver options init stop_grace_period tmpfs read_only pull_policy internal start_interval include extends cap_add platform',
      'property',
    ),
    ...items('always unless-stopped on-failure service_healthy service_started service_completed_successfully sync rebuild bridge host none json-file', 'enumMember'),
    ...items('CMD CMD-SHELL', 'enumMember'),
  ],
}

/** Docker Compose files: everything from the YAML language, with Compose's vocabulary always on. */
export const dockerCompose: Language = {
  ...yaml,
  ...meta,
  blurb: 'services with health checks, workers, proxies, secrets and watch',
  completion: { ...yaml.completion, packs: [...(yaml.completion?.packs ?? []).filter((p) => p !== yamlComposePack), composePack] },
  snippets: parseSnippets(raw),
}
