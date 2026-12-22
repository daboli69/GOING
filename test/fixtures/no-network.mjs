// Preloaded by tests that run a whole script: every request fails, as it would with the network down.
globalThis.fetch=async()=>{throw new Error('No network in tests');};
