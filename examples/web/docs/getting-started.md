---

## order: 1

# Getting started

These components are the building blocks of the shop. Each one has a page with its variants, props and shots.

## Install

```sh
pnpm add @shop/ui
```

## Use

Wrap the app in `Theme.Provider`, then import what you need:

```tsx
import { Button } from "@shop/ui";

<Button label="Buy" onPress={buy} />;
```

See [Theming](#/d/docs/theming.md) to change colours.
