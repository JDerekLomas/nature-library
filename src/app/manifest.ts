import type { MetadataRoute } from "next";

// What makes the library installable: on a phone, "Add to Home Screen" opens it full-screen from its own icon.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "The Nature Library",
    short_name: "Nature Library",
    description: "A library of living things, and a field journal for birders, divers and gardeners that works with no signal.",
    start_url: "/me?source=app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ede7d7",
    theme_color: "#ede7d7",
    categories: ["education", "reference", "travel"],
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Log a sighting", url: "/me/journal#new" },
      { name: "Start a birding outing", url: "/me/birding/outing" },
      { name: "Log a dive", url: "/me/dives#new" },
      { name: "Identify a photo", url: "/identify" },
    ],
  };
}
