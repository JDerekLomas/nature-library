import Link from "next/link";
import type { Metadata } from "next";
import { asLang, lp, type Lang } from "@/i18n/config";

// What the library and its app keep, where, and how to remove it. Written from what the code does; if the code
// changes what is collected or where it goes, this page changes with it.
const T: Record<Lang, { title: string; updated: string; lede: string; sections: { h: string; p: string[] }[]; about: string }> = {
  en: {
    title: "Privacy",
    updated: "Last updated November 2026",
    lede: "The library is free to read without an account. It carries no advertising and no analytics or tracking scripts. This page says what is kept if you do make an account, where it goes, and how to remove it.",
    sections: [
      {
        h: "Reading the library",
        p: [
          "No account is needed and nothing about you is stored by the library. Like any website, the hosting service (Vercel) keeps short-lived technical logs of requests, which include IP addresses.",
          "Pages are assembled in your browser from open sources, so your browser contacts them directly: iNaturalist, GBIF, Wikipedia and Wikimedia Commons for species and pictures; OpenStreetMap for map tiles; Photon (Komoot) and Open-Meteo when you search for a place; BigDataCloud when a point is turned into a place name; Hugging Face and jsDelivr for the identification model. Each receives what any website you visit receives (your IP address and the request itself, such as the place you searched for).",
        ],
      },
      {
        h: "If you make an account",
        p: [
          "Your email address is kept so that you can sign in (and, if you use Google to sign in, the name and picture Google provides). Sign-in emails are sent to that address and nothing else is.",
          "Your journal is kept so that it is there when you come back: sightings, birding outings, dives, your garden, saved remedies and species, the notes you write, and a profile if you fill one in. It is stored with Supabase, the database service the library uses, and only you can read it.",
          "A public profile is off unless you switch it on. When on, it shows your name, handle, the species in your collection and the dates you first found them. It never shows places, notes or your home location.",
        ],
      },
      {
        h: "Schools and classes",
        p: [
          "A teacher who registers a school in The Nature Library School stores its name, its town, and a position rounded to about a kilometre, plus the names of the classes they create.",
          "Younger pupils have no accounts. They appear only as the first names, initials or table names their teacher types in, and in the class journal beside what they saw. No surnames, contact details, photographs of pupils or map positions of observations are stored.",
          "A student who joins a class with their own account is shown to the teacher by the first name they give. A teacher can remove a student or delete a class and its journal at any time; deleting an account removes everything that account created.",
        ],
      },
      {
        h: "Location",
        p: [
          "Your position is read only when you press “Use my location”, and is rounded to about 100 metres. If you save it with an entry, it is stored with that entry in your private journal. The library does not follow your position in the background.",
          "If a photograph carries the place it was taken, that is read on your device to fill in the form; the photograph itself is re-saved without its location tags before it is stored.",
        ],
      },
      {
        h: "Photographs",
        p: [
          "Photo identification runs on your own device: the photograph is not uploaded to be identified. The optional “second opinion” is different: if you ask for one, that photograph is sent through the library to Anthropic's AI service to be described, and is not kept by the library.",
          "Photographs you attach to sightings are stored with your journal, at web addresses that are long and unlisted but not password-protected. Deleting a sighting deletes its photograph.",
        ],
      },
      {
        h: "On your device",
        p: [
          "So that the field tools work with no signal, the library keeps copies on your device: pages you have opened, field packs you download, your journal as last read, and entries waiting to be sent. Signing out removes the copy of your journal; clearing the site's data in your browser or deleting the app removes everything.",
        ],
      },
      {
        h: "Deleting your data",
        p: [
          "You can delete any sighting, outing or dive from your journal. To remove everything, open Settings in your journal and choose “Delete my account”: the account, the journal and the photographs are removed at once and cannot be recovered.",
          "The library does not sell or share your data, and does not use it for advertising.",
        ],
      },
    ],
    about: "About the library",
  },
  es: {
    title: "Privacidad",
    updated: "Última actualización: noviembre de 2026",
    lede: "La biblioteca se puede leer gratis y sin cuenta. No lleva publicidad ni scripts de analítica o seguimiento. Esta página explica qué se guarda si creas una cuenta, adónde va y cómo eliminarlo.",
    sections: [
      {
        h: "Leer la biblioteca",
        p: [
          "No hace falta cuenta y la biblioteca no guarda nada sobre ti. Como cualquier sitio web, el servicio de alojamiento (Vercel) conserva durante poco tiempo registros técnicos de las peticiones, que incluyen direcciones IP.",
          "Las páginas se componen en tu navegador a partir de fuentes abiertas, así que tu navegador se conecta directamente con ellas: iNaturalist, GBIF, Wikipedia y Wikimedia Commons para las especies y las imágenes; OpenStreetMap para los mapas; Photon (Komoot) y Open-Meteo cuando buscas un lugar; BigDataCloud cuando un punto se convierte en un nombre de lugar; Hugging Face y jsDelivr para el modelo de identificación. Cada una recibe lo que recibe cualquier sitio que visitas (tu dirección IP y la propia petición, como el lugar que buscaste).",
        ],
      },
      {
        h: "Si creas una cuenta",
        p: [
          "Se guarda tu dirección de correo para que puedas iniciar sesión (y, si entras con Google, el nombre y la imagen que Google facilita). A esa dirección solo se envían los correos de acceso.",
          "Tu diario se guarda para que esté ahí cuando vuelvas: avistamientos, salidas de aves, inmersiones, tu jardín, los remedios y especies guardados, las notas que escribes y un perfil si lo rellenas. Se almacena en Supabase, el servicio de base de datos que usa la biblioteca, y solo tú puedes leerlo.",
          "El perfil público está desactivado salvo que lo actives. Cuando está activo muestra tu nombre, tu alias, las especies de tu colección y las fechas en que las encontraste por primera vez. Nunca muestra lugares, notas ni tu lugar de residencia.",
        ],
      },
      {
        h: "Escuelas y clases",
        p: [
          "Un docente que registra un centro en la Escuela de la Biblioteca de la Naturaleza guarda su nombre, su localidad y una posición redondeada a un kilómetro aproximadamente, además de los nombres de las clases que crea.",
          "Los alumnos más pequeños no tienen cuenta. Aparecen solo con los nombres de pila, iniciales o nombres de mesa que escribe su docente, y en el diario de clase junto a lo que vieron. No se guardan apellidos, datos de contacto, fotografías de alumnos ni posiciones en el mapa de las observaciones.",
          "Un estudiante que se une a una clase con su propia cuenta aparece ante el docente con el nombre de pila que indique. El docente puede quitar a un estudiante o eliminar una clase y su diario en cualquier momento; al eliminar una cuenta se elimina todo lo que esa cuenta creó.",
        ],
      },
      {
        h: "Ubicación",
        p: [
          "Tu posición solo se lee cuando pulsas «Usar mi ubicación», y se redondea a unos 100 metros. Si la guardas con una entrada, se almacena con esa entrada en tu diario privado. La biblioteca no sigue tu posición en segundo plano.",
          "Si una fotografía lleva el lugar donde se tomó, se lee en tu dispositivo para rellenar el formulario; la fotografía se vuelve a guardar sin sus etiquetas de ubicación antes de almacenarse.",
        ],
      },
      {
        h: "Fotografías",
        p: [
          "La identificación por foto se ejecuta en tu propio dispositivo: la fotografía no se sube para identificarla. La «segunda opinión» opcional es distinta: si la pides, esa fotografía se envía a través de la biblioteca al servicio de IA de Anthropic para describirla, y la biblioteca no la conserva.",
          "Las fotografías que adjuntas a los avistamientos se almacenan con tu diario, en direcciones web largas y no publicadas, pero sin contraseña. Al eliminar un avistamiento se elimina su fotografía.",
        ],
      },
      {
        h: "En tu dispositivo",
        p: [
          "Para que las herramientas de campo funcionen sin cobertura, la biblioteca guarda copias en tu dispositivo: las páginas que has abierto, los paquetes de campo que descargas, tu diario tal como se leyó por última vez y las entradas pendientes de envío. Al cerrar sesión se elimina la copia de tu diario; al borrar los datos del sitio en tu navegador o eliminar la app se elimina todo.",
        ],
      },
      {
        h: "Eliminar tus datos",
        p: [
          "Puedes eliminar cualquier avistamiento, salida o inmersión de tu diario. Para borrarlo todo, abre Ajustes en tu diario y elige «Eliminar mi cuenta»: la cuenta, el diario y las fotografías se eliminan de inmediato y no se pueden recuperar.",
          "La biblioteca no vende ni comparte tus datos, y no los usa para publicidad.",
        ],
      },
    ],
    about: "Acerca de la biblioteca",
  },
};

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  return { title: T[asLang((await params).lang)].title };
}

export default async function Privacy({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const t = T[lang];
  return (
    <div className="mx-auto max-w-[760px] px-4 sm:px-6 pt-12 pb-6">
      <p className="label text-ink-2">{t.updated}</p>
      <h1 className="font-display text-[clamp(2.4rem,5vw,3.8rem)] leading-none mt-2">{t.title}</h1>
      <p className="mt-5 text-lg text-ink-2 leading-relaxed">{t.lede}</p>
      {t.sections.map((s) => (
        <section key={s.h} className="mt-10">
          <h2 className="font-display text-2xl border-b border-ink pb-2">{s.h}</h2>
          {s.p.map((p) => (
            <p key={p.slice(0, 40)} className="mt-3 leading-relaxed">
              {p}
            </p>
          ))}
        </section>
      ))}
      <p className="mt-12">
        <Link href={lp(lang, "/about")} className="link-ink">
          {t.about} →
        </Link>
      </p>
    </div>
  );
}
