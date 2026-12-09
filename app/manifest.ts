import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vaulted Intl",
    short_name: "Vaulted Intl",
    description: "Track purchases, sales and profit for your collectibles business.",
    start_url: "/",
    display: "standalone",
    background_color: "#050a1d",
    theme_color: "#050a1d",
    icons: [
      {
        src: "/vaulted-logo.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/maskable-icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
