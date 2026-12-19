# chief rubber duck 🦆

a meditating rubber duck for your terminal.

![the duck at night, dawn, day, and in a storm](assets/duck-scenes.png)

```
                                                              ........             =
........... =          ╭───────────────────────────────────╮.............           
..............         │ the pond is bigger than the duck. │....%..........=   =    
....=........          ╰───────────────────────────────────╯:.+@...........=..      
                                      ..:-:............::::-+-@@.::.............
                                 .....:--:.......=++==....:::-*@@+.................
                             -.......:--::....+%%%%%%%%==....:--*+++...............
...........................-........::=::...=%%%%%%%%%%%%=....:-::..-...............
....................................:--:....%%%%%%%%*%*###....:--:..................
.....................................:-:....%%%%%%%%**++++....:--:..................
......:.................===......===#%%%%%%%%%%%%%%%%##**-....:-::..................
.........................++%%%%%%%%%%%%%%####%#%%%%%%####....:--:...................
...........................=%%%%%%%#%%%#%%%##%%#%%########..:--:...........:........
..........................#%%%%%##%#%%%%%%%%###%#########*::-::........:............
..........................#%%%%%#%##%%%%#%###############--::.......................
..........................=%%%%%#%*####################*::..........................
:::::......................=*################*********+::::::---::::::::::..........
:::::::::::::::::::::::::::--=+**########**********++=====::::---------:::::::::::::
::::::::::--++:::::::::::=========++*+++*++++++++++====---:::::-------::::::::::::::
..........--==--........::-======--================--------::::----::::::::.......::
..........................:-------------------------------:...:::::--===::::::::::..
..........................:-------------------:---------:....:::::::................
...........................:::::::::::::::::::::::::::::::.......::::...............
...................................::::::::::::::::::::::...........................
```

the rubber duck is a playful take on spirituality. like the swan that
glides on water, flies in the air, and walks on land, the duck is a
metaphor for the spiritual master ferrying souls across the ocean of
maya, the delusion.

also, the duck debugs code. explain your problem to the duck. slowly.
the bug is hiding in the part you skipped.

## usage

```sh
npx chiefrubberduck              # the duck bobs beside you (q to leave the pond)
npx chiefrubberduck --wisdom     # one line of duck wisdom, then it floats away
npx chiefrubberduck --say "…"    # the duck says your words back to you
npx chiefrubberduck --sit 7      # a breathing sit with the duck, 7 minutes
npx chiefrubberduck --statusline # one line, for your harness status bar
npx chiefrubberduck --mcp        # MCP server (stdio) for your harness
```

zero dependencies. node >= 16. respects `NO_COLOR` and `--no-color`.
piped output prints one calm frame and exits, so it never hangs a script.

the duck is drawn procedurally in truecolor half-blocks — gradient
shading, orange beak, folded wing, a breathing halo — floating on a
living pond: ripples, its own reflection, lily pads, a lotus, drifting
clouds, stars and fireflies at night. the scene follows your clock
(dawn / pond / dusk / night), or pick one: `--scene storm` if the
sprint is going that way. `--big` for a grander duck, `--small` for a
pocket one.

it breathes. it blinks, tilts its head, stretches a wing, wiggles its
tail, and every so often hops and spins around for no reason. wisdom
surfaces in a bubble and dissolves. near-zero cpu. it is not doing
anything. that is the point.

### keys, while bobbing

```
space / click   squeeze the duck (it squeaks; --bell for sound)
w               wisdom, now
s               sit (7 minutes, breathing footer; s again to stand)
f               spin
t               change scene (dawn → pond → dusk → night → storm)
← →             swim
↑               hop
q               leave the pond
```

## beside your ai coding harness

the duck does not replace your harness. it sits beside it, in a split
pane, doing nothing, beautifully. three real ways to wire it in:

### 1. a split pane (works everywhere, today)

tmux, zellij, wezterm, iterm — open a small pane and run:

```sh
npx chiefrubberduck
```

that's it. the duck is now in the room while claude code / codex /
opencode does the typing. this is the intended habitat.

### 2. claude code status line

claude code can run any shell command as its status line
(`statusLine` in `~/.claude/settings.json`, or `/statusline`).
the command receives session JSON on stdin and prints what shows.
the duck speaks that protocol:

```json
{
  "statusLine": {
    "type": "command",
    "command": "npx -y chiefrubberduck --statusline",
    "refreshInterval": 60
  }
}
```

a fresh line of duck wisdom under your session, once a minute.
(note: `npx` adds startup latency; `npm i -g chiefrubberduck` and
calling `chiefrubberduck --statusline` directly is snappier.)

claude code hooks can also summon the duck at lifecycle moments —
e.g. a `Stop` hook that prints a wisdom line when a turn ends.
hooks run shell commands, so `chiefrubberduck --wisdom` just works.

### 3. MCP server (claude code, codex, opencode, …)

`--mcp` runs a zero-dependency MCP server over stdio with three tools:

- `duck_wisdom` — one line of duck wisdom
- `duck_reflect` — explain your problem; the duck mirrors it back with a nudge
- `duck_sit` — breathing-sit guidance before answering

claude code:

```sh
claude mcp add chiefrubberduck -- npx -y chiefrubberduck --mcp
```

codex (`~/.codex/config.toml`):

```toml
[mcp_servers.chiefrubberduck]
command = "npx"
args = ["-y", "chiefrubberduck", "--mcp"]
```

opencode (`opencode.json`):

```json
{
  "mcp": {
    "chiefrubberduck": {
      "type": "local",
      "command": ["npx", "-y", "chiefrubberduck", "--mcp"]
    }
  }
}
```

then your agent can consult the duck mid-task. the duck has no answers.
only you do. but sometimes the agent needs to hear that too.

### what's real vs. what's next

- **real today:** split pane, claude code status line + hooks, MCP in
  all three harnesses (config shapes above follow each tool's docs;
  opencode also has a plugin system — server plugins in
  `.opencode/plugins/` and TUI plugins — where a duck could one day
  live in the sidebar; that's a v2 adventure, not this prototype).
- **not real (yet):** no harness currently lets a third-party animated
  character render *inside* its own TUI chrome, except opencode's TUI
  plugins. the duck respects the boundary and bobs beside, not inside.

## philosophy

[chiefrubberduck.com](https://chiefrubberduck.com) — guiding you to
harmonize the divine essence within, by being a rubber duck.

⚇⚇⚇❂⚇⚇⚇

## license

MIT. the duck is free. the duck was always free.
