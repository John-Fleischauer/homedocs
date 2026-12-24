# Roadmap

Work agreed on but not yet built. The integrations and Home Assistant plans are in
ARCHITECTURE.md.

## Systems: what's left

Systems shipped in October 2026 (table, page, fixture picker, guide grouping, Home tiles, MCP
`list_systems`/`get_system`). Not done yet:
- **`find_part_for` by system** ("what filter does the HVAC take?"). `get_system` answers it today
  with its parts list.
- **Reordering systems.** They keep the seed order, and new ones go last.

## Jobs: left out for now

- **Reading a label from a photo** (a paint can, a bulb box) to fill in a part. It would send the
  photo to an outside service, or need a model on the host.
- **Suggesting what a room is missing** ("no smoke detector listed").
