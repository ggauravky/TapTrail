type Thing = { "@type": string; [property: string]: unknown };

/** Facts for search engines. Only for what the page also shows to people. */
export const JsonLd = ({ data }: { data: Thing | Thing[] }) => (
  <script
    type="application/ld+json"
    dangerouslySetInnerHTML={{
      __html: JSON.stringify(
        Array.isArray(data)
          ? { "@context": "https://schema.org", "@graph": data }
          : { "@context": "https://schema.org", ...data },
        // A "<" inside a text could otherwise end the script element.
      ).replace(/</g, "\\u003c"),
    }}
  />
);
