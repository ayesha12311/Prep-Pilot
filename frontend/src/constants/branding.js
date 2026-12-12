// Centralized branding and copy configuration for Prep-Pilot
// Edit this file to easily customize product names, taglines, hero copy, and feature descriptions.

export const BRANDING = {
  name: "Prep-Pilot",
  tagline: "Plan · Practice · Progress",
  badge: "Campus Placement Preparation",
  
  hero: {
    titlePrefix: "Your Placement Journey,",
    titleHighlight: "Simplified.",
    subtitle:
      "AI-powered resume analysis, aptitude practice, mock interviews, and progress tracking — all in one modular platform designed for ambitious students.",
    primaryCta: "Start Your Journey",
    secondaryCta: "Explore Features",
  },

  featuresSection: {
    heading: "Tailored Tools for Placement Success",
    subheading:
      "Each module works independently to give you clear, actionable feedback without confusing merged scores.",
    features: [
      {
        id: "resume",
        title: "Resume Analysis",
        icon: "📄",
        description:
          "Extract key skills, evaluate ATS compatibility, and receive tailored suggestions against your target job descriptions.",
        accentColor: "from-sky-500 to-blue-600",
      },
      {
        id: "aptitude",
        title: "Aptitude Practice",
        icon: "📊",
        description:
          "Sharpen quantitative, logical, and verbal reasoning skills with role-weighted questions and instant explanations.",
        accentColor: "from-blue-600 to-indigo-600",
      },
      {
        id: "interview",
        title: "Mock Interviews",
        icon: "👥",
        description:
          "Experience realistic mock interviews with adaptive follow-ups, communication feedback, and confidence scoring.",
        accentColor: "from-indigo-600 to-purple-600",
      },
      {
        id: "progress",
        title: "Track Your Progress",
        icon: "📈",
        description:
          "Monitor your growth across every module independently with transparent reports and actionable next steps.",
        accentColor: "from-purple-600 to-fuchsia-600",
      },
    ],
  },

  howItWorks: {
    heading: "How Prep-Pilot Works",
    subheading: "A proven, step-by-step path from campus to your dream placement offer.",
    steps: [
      {
        stepNumber: "01",
        title: "Create Profile & Select Role",
        description: "Set up your candidate account, specify your target job role, and paste the job description you are preparing for.",
      },
      {
        stepNumber: "02",
        title: "Practice with AI Modules",
        description: "Work through resume optimization, timed aptitude sets, and mock interview rounds at your own pace.",
      },
      {
        stepNumber: "03",
        title: "Review Independent Reports",
        description: "Analyze individual score breakdowns for Resume, Aptitude, and Interview — distinct and unmerged.",
      },
      {
        stepNumber: "04",
        title: "Get Placement Ready",
        description: "Bridge identified skill gaps with targeted suggestions and walk into campus placements with confidence.",
      },
    ],
  },

  finalCta: {
    heading: "Your dream placement starts with preparation.",
    subheading: "Join fellow students using Prep-Pilot to master resumes, aptitude tests, and interview rounds.",
    ctaButton: "Start Your Journey Today",
  },

  auth: {
    login: {
      heading: "Welcome back",
      subtitle: "Log in to continue your journey",
      submitButton: "Log in",
      signupPrompt: "Don't have an account?",
      signupLink: "Create Account",
      keepSignedIn: "Keep me signed in",
      forgotPassword: "Forgot password?",
    },
    signup: {
      heading: "Create an account",
      subtitle: "Start preparing for your campus placements today",
      submitButton: "Create Account",
      loginPrompt: "Already have an account?",
      loginLink: "Log in",
      termsNotice: "I agree to the Terms of Service and Privacy Policy",
    },
  },
};
