"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider } from "next-themes"

/**
 * RailBondhu is designed as a light-only product (surface and ink colours are fixed
 * light tokens). Forcing the light theme keeps shadcn tokens — including Dialogs
 * portaled to `<body>` — readable regardless of the operating system's colour scheme.
 */
function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      forcedTheme="light"
      disableTransitionOnChange
      {...props}
    >
      {children}
    </NextThemesProvider>
  )
}

export { ThemeProvider }
