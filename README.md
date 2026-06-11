![Banner](docs/banner.png)

# Marzban Plugin

Manage a Marzban VPN panel directly from Myrax. Not an iframe — talks to Marzban API through a runtime proxy, renders UI natively.

## Install

```sh
myrax add-ons enable
myrax plugin install https://github.com/Myrax-panel/marzban-plugin
```

## What it does

- Users: list, create, edit, delete, reset usage, revoke sub
- Admins: list, create, delete, toggle users
- Nodes: list, create, edit, reconnect, delete
- Hosts, templates, core config — all editable
- Stats overview from Marzban API

## Runtime

Node.js proxy, stores admin token server-side (not in browser).

```text
GET  /health
POST /connect
POST /disconnect
*    /api/*
```
