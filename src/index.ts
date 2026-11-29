#!/usr/bin/env node
import { TonalMCPServer } from './server.js';

const server = new TonalMCPServer();
server.run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
