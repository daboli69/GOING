// Preloaded by tracker tests: the clock stands still at TRACK_NOW and every request fails, so a run depends only on its files.
const at=Date.parse(process.env.TRACK_NOW), Real=Date;
if(!Number.isFinite(at))throw new Error('TRACK_NOW is required');
globalThis.Date=class extends Real{constructor(...args){if(args.length)super(...args);else super(at);}static now(){return at;}};
globalThis.fetch=async()=>{throw new Error('No network in tests');};
