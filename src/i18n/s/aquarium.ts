export const en = {
  title: "The Aquarium",
  metaDesc: "Life under water: fish, sharks and rays, whales and dolphins, turtles, octopuses, corals and kelp, from the open ocean to rivers and lakes.",
  kicker: "Room · Water life",
  intro: (n: number) => `Everything that lives in water, from coral reefs and the open ocean to rivers, lakes and mangroves. ${n} sheets, each with field marks, where and when to see it, and how it is faring.`,
  all: "All water",
  sea: "Sea",
  fresh: "Fresh water",
  groups: {
    Actinopterygii: "Fish", Sarcopterygii: "Lobe-finned fish", Elasmobranchii: "Sharks & rays", Mammalia: "Whales, dolphins & seals", Reptilia: "Turtles & crocodiles",
    Amphibia: "Amphibians", Cephalopoda: "Octopuses & squid", Mollusca: "Shells & sea slugs", Malacostraca: "Crabs, lobsters & shrimps", Arthropoda: "Other arthropods",
    Cnidaria: "Corals & jellyfish", Echinodermata: "Starfish & urchins", other: "Other water life", plants: "Seaweeds & water plants",
  } as Record<string, string>,
  everyFish: "Every fish species, family by family →",
  waterbirds: "Waterbirds live in the Aviary →",
  divers: "Diving or snorkelling? Log what you see on every dive →",
};

export const es: typeof en = {
  title: "El Acuario",
  metaDesc: "La vida bajo el agua: peces, tiburones y rayas, ballenas y delfines, tortugas, pulpos, corales y algas, del océano abierto a ríos y lagos.",
  kicker: "Sala · Vida acuática",
  intro: (n: number) => `Todo lo que vive en el agua, de los arrecifes de coral y el océano abierto a ríos, lagos y manglares. ${n} fichas, cada una con rasgos de campo, dónde y cuándo verlo y cómo le va.`,
  all: "Todas las aguas",
  sea: "Mar",
  fresh: "Agua dulce",
  groups: {
    Actinopterygii: "Peces", Sarcopterygii: "Peces de aletas lobuladas", Elasmobranchii: "Tiburones y rayas", Mammalia: "Ballenas, delfines y focas", Reptilia: "Tortugas y cocodrilos",
    Amphibia: "Anfibios", Cephalopoda: "Pulpos y calamares", Mollusca: "Conchas y babosas marinas", Malacostraca: "Cangrejos, langostas y gambas", Arthropoda: "Otros artrópodos",
    Cnidaria: "Corales y medusas", Echinodermata: "Estrellas y erizos de mar", other: "Otra vida acuática", plants: "Algas y plantas acuáticas",
  },
  everyFish: "Todas las especies de peces, familia por familia →",
  waterbirds: "Las aves acuáticas viven en el Aviario →",
  divers: "¿Buceas o haces esnórquel? Registra lo que ves en cada inmersión →",
};
