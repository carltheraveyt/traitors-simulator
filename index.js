// Pterodactyl entry point. Local desktop startup remains server/app.js.
import { startPterodactyl } from './server/pterodactyl.js';

try {
  startPterodactyl();
} catch (error) {
  console.error(`The Quiet Table could not start: ${error.message}`);
  process.exitCode = 1;
}
