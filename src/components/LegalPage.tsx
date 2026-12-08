type LegalPageKind = "privacy" | "terms"

const documents: Record<LegalPageKind, {
  title: string
  intro: string
  sections: { title: string; paragraphs: string[] }[]
}> = {
  privacy: {
    title: "Privacy Policy",
    intro: "This policy describes how Open The System's 10th Planet Warmup Trainer handles information when you use openthesystem.app.",
    sections: [
      {
        title: "Information stored in your browser",
        paragraphs: [
          "You do not need a learner account. Training progress, preferences, and any unsaved tagger drafts are stored in your browser and are not synced to our server. Clearing this site's browser data removes them.",
        ],
      },
      {
        title: "Analytics",
        paragraphs: [
          "We use Google Analytics 4 to understand how the service is used. Google may process information such as browser and device details, page views, interactions, and identifiers through cookies or similar technologies. Google's processing is governed by Google's privacy policy. You can limit cookies or use browser controls that block analytics.",
        ],
      },
      {
        title: "Authorized editor sign-in",
        paragraphs: [
          "The tagger is restricted to authorized editors. If you sign in, Google provides account information including your email address so we can check access and issue an editor session token. The token is stored in your browser. We do not receive or store your Google password. Changes an authorized editor submits to the warmup catalog are sent to our API and stored with the catalog.",
        ],
      },
      {
        title: "Service providers and retention",
        paragraphs: [
          "Google and the providers that host the site or API may process information needed to provide, measure, and protect the service, including basic connection data. We do not sell personal information. Browser-stored data remains until you clear it; analytics and provider data are handled under those providers' policies and settings.",
        ],
      },
      {
        title: "Changes and questions",
        paragraphs: [
          "We may update this policy as the service changes. The date at the top shows when it was last revised.",
        ],
      },
    ],
  },
  terms: {
    title: "Terms of Service",
    intro: "By using the Open The System 10th Planet Warmup Trainer at openthesystem.app, you agree to these terms.",
    sections: [
      {
        title: "Training and safety",
        paragraphs: [
          "The service provides educational martial-arts training material, not medical advice or a substitute for in-person coaching. Jiu-jitsu and physical exercise carry a risk of injury. Practice within your abilities, follow your coach's and gym's instructions, and stop if you feel pain or unsafe.",
        ],
      },
      {
        title: "Acceptable use",
        paragraphs: [
          "Use the service lawfully and do not disrupt it, bypass access controls, or use the tagger or other editing tools without authorization.",
        ],
      },
      {
        title: "Content and availability",
        paragraphs: [
          "The service and its content are provided for personal training and reference. Unless applicable law or permission allows otherwise, do not copy, redistribute, or commercially exploit the site's content.",
          "We may change, suspend, or discontinue any part of the service. Content may contain errors or become unavailable, and we do not guarantee uninterrupted access or specific training results.",
        ],
      },
      {
        title: "Disclaimers and liability",
        paragraphs: [
          "To the extent permitted by law, the service is provided \"as is\" without warranties. To the extent permitted by law, the service operator is not liable for indirect or consequential loss arising from use of the service. Nothing in these terms limits rights or liability that cannot legally be limited.",
        ],
      },
      {
        title: "Changes to these terms",
        paragraphs: [
          "We may update these terms as the service changes. Continued use after an update means you accept the revised terms.",
        ],
      },
    ],
  },
}

export default function LegalPage({ kind }: { kind: LegalPageKind }) {
  const document = documents[kind]

  return (
    <main className="space-y-6 py-6">
      <a href="/" className="text-muted underline underline-offset-4">← Home</a>
      <header className="space-y-2 border-b border-border pb-5">
        <p className="text-xs uppercase tracking-widest text-muted">Open The System</p>
        <h1>{document.title}</h1>
        <p className="text-xs text-muted">Last updated December 8, 2026</p>
        <p className="pt-2">{document.intro}</p>
      </header>
      {document.sections.map(section => (
        <section key={section.title} className="space-y-2">
          <h2>{section.title}</h2>
          {section.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
        </section>
      ))}
    </main>
  )
}
