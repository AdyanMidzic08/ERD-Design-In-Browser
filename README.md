<p align="center">
  <img src="docs/icon.svg" width="112" alt="ERD-Design-In-Browser icon">
</p>

# ERD-Design-In-Browser

A browser-based ERD editor for practicing database design: draw tables, connect them with crow's foot relationships and export the result as PNG, PDF, SVG, SQL or JSON.

**Live:** https://adyanmidzic08.github.io/ERD-Design-In-Browser/

![Screenshot of the ERD editor](docs/screenshot.png)

> **Note:** This project is vibe-coded. It was built with AI assistance (Claude) as a learning tool for my DBI classes. Expect rough edges.

## Features

- Unlimited diagrams, saved automatically in your browser (localStorage)
- Folders to organize your diagrams: create, rename, delete and move documents via the ⋯ menu or drag & drop
- Tables with PK/FK markers, attribute names and data types
- Crow's foot notation: exactly one, zero or one, one or many, zero or many
- Right-click menus to insert, delete, duplicate and reorder rows and to set keys
- Undo/redo, copy/paste, duplicate, box selection, zoom and pan
- Export as PNG, PDF (A4), SVG, SQL (`CREATE TABLE` with primary and foreign keys) and JSON (re-importable)

## Getting started

Open the [live version](https://adyanmidzic08.github.io/ERD-Design-In-Browser/), or open `index.html` locally in your browser. There's nothing to install and no server.

Diagrams are stored per browser. To move them between browsers or between the local and online versions, export them as JSON and import them again.

## Usage

- Drag a shape from the left panel onto the canvas, or double-click an empty spot
- Double-click a cell to edit it. `Tab` jumps to the next cell and adds a new row after the last one
- Drag from a blue dot on a table's edge to another table to create a relationship
- Right-click a row, table, relationship or the empty canvas for more options
- Scroll or hold `Space` and drag to pan. `Cmd/Ctrl` + scroll zooms
- Collapse the shapes and properties panels with « / » for more canvas space (`Cmd/Ctrl` + `.` toggles both)

## Test

```bash
node tests/selfcheck.js
```
