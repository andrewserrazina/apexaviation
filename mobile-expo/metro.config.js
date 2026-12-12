// Apex Advantage mobile client -- Metro monorepo configuration.
//
// The wire-contract types in ../shared/mobile-dto/index.ts live OUTSIDE
// this project directory on purpose (see that file's own header comment):
// it is the one dependency-free source of truth shared with the Deno Edge
// Functions in ../portal/supabase/functions/. This app must import it
// directly, never copy/fork its interfaces -- so Metro needs to be told
// this is a (small, two-package) monorepo: watch the repo root in
// addition to this project so it can resolve a relative import that
// climbs out of mobile-expo/, while still resolving node_modules from
// this project first (never hoisting/duplicating native deps from the
// repo root, which has none).
const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

const projectRoot = __dirname
const workspaceRoot = path.resolve(projectRoot, '..')

const config = getDefaultConfig(projectRoot)

config.watchFolders = [workspaceRoot]
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')]

// .glb is not in Expo's default assetExts. Narrow, low-collision addition
// (nothing else in this app uses .glb) so the Systems Lab feasibility
// prototype's one real binary asset (dev/systems-lab-prototype/assets/
// systems-lab/packages/pitot-static/0.1.0/model/pa28-140.glb) can be
// require()'d and resolved to a real on-device file via expo-asset, the
// same way any other Metro asset is -- see
// dev/systems-lab-prototype/SystemsLabPrototypeScreen's materialization
// step for why this one file uses the asset pipeline while its sibling
// .js/.css/.json files (sourceExts, not assetExts, and not safe to add
// globally) are embedded as text instead.
config.resolver.assetExts = [...config.resolver.assetExts, 'glb']

module.exports = config
