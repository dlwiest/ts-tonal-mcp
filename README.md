# Tonal MCP Server

A Model Context Protocol (MCP) server for Tonal fitness data, built on [`@dlwiest/ts-tonal-client`](https://github.com/dlwiest/ts-tonal-client). Exposes workout history, per-set telemetry, muscle readiness, strength scores, Tonal's guided catalog, and custom workout creation and editing over stdio or Streamable HTTP.

## Features

- **Workout history and telemetry:** recent sessions, paginated activity history, formatted summaries, and per-set load, reps, ROM, RIR, modifiers, PRs, and rest timing.
- **Readiness and progress:** muscle readiness by region, weekly goal metrics, headline Strength Scores, lifetime stats, streaks, and achievements.
- **Movement and library search:** filter Tonal's movement catalog and search 3,000+ guided workouts and 300+ multi-week programs.
- **Custom workout management:** create, inspect, estimate, edit, and delete custom workouts with per-set programming, training modes, supersets, and optional pound-to-percentage conversion.
- **Dual transport:** stdio by default, or stateless Streamable HTTP with bearer-token auth for remote deployments.

## Installation

Clone and build from source:

```bash
git clone https://github.com/dlwiest/ts-tonal-mcp.git
cd ts-tonal-mcp
npm install
npm run build
```

## Configuration

The server requires your Tonal credentials as environment variables:

```bash
export TONAL_USERNAME="your_email@example.com"
export TONAL_PASSWORD="your_password"
```

Or pass a `.env` file via Node 20+'s built-in loader:
```bash
node --env-file=.env dist/index.js
```

Optional environment variables:
- `MCP_CACHE_DIR`: override where `@dlwiest/ts-tonal-client` stores cached movements, library indexes, and completed workout activities (defaults to `$XDG_CACHE_HOME/ts-tonal-client` or `~/.cache/ts-tonal-client`).

## Usage

### Claude Desktop

Add to your Claude Desktop configuration (`~/Library/Application Support/Claude/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "tonal": {
      "command": "node",
      "args": ["/path/to/ts-tonal-mcp/dist/index.js"],
      "env": {
        "TONAL_USERNAME": "your_email@example.com",
        "TONAL_PASSWORD": "your_password"
      }
    }
  }
}
```

### Claude Code

Add the server to Claude Code using the CLI:

```bash
claude mcp add tonal-mcp node /path/to/ts-tonal-mcp/dist/index.js -e TONAL_USERNAME=your_email -e TONAL_PASSWORD=your_password
```

### Remote (HTTP) Deployment

Set `MCP_TRANSPORT=http` to serve MCP over Streamable HTTP instead of stdio. The server listens on `HOST` (default `0.0.0.0`) and `PORT` (default `8080`) at `/mcp`, with a `/health` endpoint for health checks. `MCP_AUTH_TOKEN` is required in this mode, and clients must send it as `Authorization: Bearer <token>`.

```bash
MCP_TRANSPORT=http MCP_AUTH_TOKEN=$(openssl rand -hex 32) npm start
```

Connect from Claude Code:

```bash
claude mcp add --transport http tonal https://your-host/mcp --header "Authorization: Bearer <token>"
```

### Direct Usage

```bash
# Run the server directly (stdio mode)
npm start

# Or run the built JavaScript directly
node dist/index.js
```

## Available Tools

The server provides 24 tools for LLM interactions:

| Tool | Description |
|------|-------------|
| `get_muscle_readiness` | Get current muscle readiness percentages for recovery planning |
| `get_movements` | Browse Tonal movements/exercises, optionally filtered by muscle groups |
| `search_movements` | Advanced search with 11+ filters (muscle groups, equipment, arm angle, skill level, etc.) |
| `get_recent_workouts` | View recent workout history with summary statistics |
| `get_user_stats` | Get comprehensive fitness statistics and current streak |
| `get_recent_progress` | Analyze recent progress including workout frequency and trends |
| `get_goal_metrics` | Get weekly goal metrics (Volume, Work, Movement Quality Score, Strength Sets, Power Reps, Endurance Sets, Functional Strength Score) with the current week's actual, target, and range plus a recent trend; optional name `filter` |
| `get_strength_scores` | Get Tonal's headline current Strength Score by body region and a compact per-activity trend; optional `days` is a calendar-day lookback, not a row count |
| `get_achievements` | Get the total achievements earned, the next milestones, and earned achievements newest first; optional `limit` (default 15) |
| `list_workout_activities` | List one page of workout activities using the oldest-first API `offset` (default 0) and `limit` from 1 to 100 (default 20) |
| `get_workout_activity_details` | Get one completed activity with performed sets, movement names, weights, reps, one-rep max, volume, range of motion, prescriptions, set modifiers, reps in reserve, personal records, and set timing |
| `get_workout_summary` | Get one formatted workout summary with session metadata and a per-movement breakdown |
| `list_custom_workouts` | List all your custom workouts created on Tonal |
| `create_workout` | Create a new custom workout with exercises, sets, reps/duration, and block grouping; the title must not match an existing custom workout |
| `delete_custom_workout` | Delete a custom workout by name or `workoutId`; requires `confirm: true` |
| `get_custom_workout_details` | Get detailed information about a custom workout including all sets |
| `get_workout_for_editing` | Get the complete editable structure of an existing workout |
| `update_workout` | Update an existing workout by replacing its full set list |
| `estimate_workout_duration` | Estimate how long a prescribed workout would take, without creating or modifying anything |
| `get_suggested_weights` | Get Tonal's last recorded suggested weight in pounds per on-machine movement (an estimate of what 100% loads), from your most recent performed set |
| `search_workout_library` | Search Tonal's published guided workouts by text, level, target area, training type, device, length, and equipment (required, or limited to what you own), newest first |
| `search_program_library` | Search Tonal's published programs by text, level, weeks, workouts per week, device, and equipment, newest first |
| `get_library_workout` | Get a guided workout's exercises in the shape `create_workout` accepts, flagging sets with no weight percentage |
| `get_library_program` | Get a program's week-by-week schedule of workouts |

The library tools read Tonal's full catalog (over 3,000 workouts and 300 programs) through the client's on-disk cache, so only the first search in a 24-hour window downloads it.

### Per-set programming

`create_workout`, `update_workout`, and `estimate_workout_duration` accept `setDetails` when sets differ. Each entry may contain `reps`, `duration`, `weight`, `warmUp`, `dropSet`, `burnout`, `spotter`, `eccentric`, `chains`, `flex`, and `description`. When present, `setDetails` is authoritative and its length is the set count. Without it, the existing `sets`, `reps`, `duration`, and `weight` fields still create uniform sets. An exercise-level `weight` acts as the fallback for any set that omits its own.

Mode flags default to `false` when omitted. `get_workout_for_editing` preserves them in `setDetails`, including for otherwise uniform sets, so passing those exercises back to `update_workout` retains modes enabled on the Tonal touchscreen. Requests enabling `spotter`, `eccentric`, `chains`, or `burnout` are rejected only when the movement explicitly reports the matching `onMachineInfo.*Disabled` flag as `true`; missing support metadata does not block them. Tonal reports no equivalent disabled flag for `flex`.

### Weights in pounds

Tonal stores a set's weight as a percentage of its suggested weight for the movement, which it records on every performed set. In measured history, the loaded weight matched percentage × suggested weight within 1 lb on 97% of sets without eccentric, chains, or Smart Flex. The suggestion depends on the prescribed reps: in every session that mixed rep counts for a movement, the higher-rep sets carried a lower suggestion. `weight` (a percentage) works exactly as before. `weightLb` is an optional alternative (exercise level or per set, never alongside `weight` at the same level) that converts each set's pounds using the suggestion from your most recent performance of that movement at the same reps (or duration, for timed movements) in the last 20 Tonal workouts. That recorded suggestion may already have changed, so converted pounds are estimates: in measured history it carried into the next session within 5% for 92% of sets. Results outside 1–100% are rejected: Tonal's own programming never exceeds 100%, and higher values are unverified on a trainer. Off-machine movements, or movements you haven't performed recently at that rep count, need `weight`. The response lists each conversion, and `get_suggested_weights` shows the suggestions available per rep count. Because the stored value is a percentage, the trainer's load rises with Tonal's suggestion as you progress.

```json
{
  "title": "Bench Progression",
  "exercises": [
    {
      "movementName": "Bench Press",
      "setDetails": [
        { "reps": 10, "weight": 40, "warmUp": true },
        { "reps": 8, "weight": 55 },
        { "reps": 6, "weight": 65, "dropSet": true }
      ]
    }
  ]
}
```

Deletion also requires an explicit opt-in. Pass the exact workout name and `"confirm": true` to `delete_custom_workout`; requests without confirmation do not delete anything.

The tools that read, edit, or delete an existing workout find it by exact `workoutName` (case-insensitive) or by the `workoutId` that `list_custom_workouts` shows. When several workouts share a name, which can happen with ones built on the trainer or in the app, the tool lists their IDs and you pass `workoutId` to pick one. `create_workout` and a renaming `update_workout` refuse a title another custom workout already uses.

## Example Prompts

Once connected, an assistant can handle requests such as:

**Fitness Insights:**
- *"Should I work out today?"* → checks muscle readiness by region
- *"What did I do this week?"* → summarizes recent workouts and volume
- *"How's my progress lately?"* → reviews 30-day frequency, goal metrics, and Strength Score trend
- *"Am I staying consistent with my workouts?"* → checks workout frequency and streaks

**Exercise and Library Discovery:**
- *"What chest exercises are available?"* → filters movements by muscle group
- *"Show me beginner-friendly leg exercises"* → searches movements by skill level and body region
- *"Find 30-minute upper-body guided workouts I can do with just handles and a bench"* → searches Tonal's guided library with equipment filtering

**Workout Management:**
- *"Show me my custom workouts"* → lists custom workouts with IDs
- *"Create a push/pull workout with warmup and cooldown"* → builds a structured custom workout
- *"Show me details for 'Upper Body Blast'"* → inspects full block and set structure
- *"Edit 'Upper Body Blast' and make its last set a drop set"* → loads editable structure and replaces the set list
- *"Delete my workout called 'Old Routine'"* → previews the target workout, then deletes only on explicit confirmation

## Development

```bash
# Install dependencies
npm install

# Build TypeScript
npm run build

# Type checking (src and tests)
npm run typecheck

# Run tests
npm test

# Development mode (watch)
npm run dev
```

### Adding a Tool

1. Implement the tool handler in `src/tools/` (e.g., `src/tools/analytics.ts`).
2. Register the tool definition, input schema, and MCP annotations in `src/tools/registry.ts` (the single source of truth discovered by the server).
3. Add the tool to the table and tool count in this `README.md`.
4. Add tests in `tests/` and run `npm run typecheck && npm test && npm run build`.

`tests/registry-schemas.test.ts` verifies that the `README.md` tool table and stated tool count stay in sync with `src/tools/registry.ts`. Note that `npm test` runs via `tsx`, which strips types without checking them; run `npm run typecheck` to typecheck both `src/` and `tests/` (`tsconfig.test.json`).

## Protocol

Implements the Model Context Protocol (MCP) over stdio (default) or Streamable HTTP (`MCP_TRANSPORT=http`), compatible with Claude Desktop, Claude Code, and other MCP clients.

## Security

- Credentials are handled via environment variables and are not written to disk or logged
- Movement and guided-library catalogs are cached locally for 24 hours, and completed workout activities are cached permanently (override the directory with `MCP_CACHE_DIR`)
- All communication with Tonal's API goes through [`@dlwiest/ts-tonal-client`](https://github.com/dlwiest/ts-tonal-client) (an unofficial community client)

## Dependencies

- [`@dlwiest/ts-tonal-client`](https://github.com/dlwiest/ts-tonal-client) - Tonal API client
- [`@modelcontextprotocol/sdk`](https://modelcontextprotocol.io/) - MCP SDK

## License

ISC

## Contributing

Pull requests for new Tonal tools, tighter validation, or documentation improvements are welcome. See [Adding a Tool](#adding-a-tool) for the checklist and verification commands.

## Contact

For questions or support, please contact [Derrick Wiest](mailto:me@dlwiest.com).