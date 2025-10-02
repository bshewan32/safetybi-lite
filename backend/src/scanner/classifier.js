// High-confidence pattern matching (check FIRST before keyword matching)
const NAMING_CONVENTIONS = {
  procedure: [
    /^SP[-\s]?\d+/i,        // SP01, SP-27, SP 31
    /^SOP[-\s]?\d+/i,       // SOP-001
    /^WI[-\s]?\d+/i,        // WI-001, Work Instruction
  ],
  policy: [
    /^POL[-\s]?\d+/i,       // POL-001
    /policy$/i,              // ends with "policy"
  ],
  form: [
    /^Form\s+\d+/i,         // Form 045
    /^F[-\s]?\d+/i,         // F-001
  ],
  incident: [
    /^\d{5}$/,              // 21xxx, 22xxx (your incident numbering)
  ],
  audit: [
    /inspection\s+report/i,
    /audit\s+report/i,
  ]
};

// ISO clause mappings for naming conventions
const NAMING_CONVENTION_CLAUSES = {
  procedure: '8.1',
  policy: '5.2',
  form: null,      // forms vary
  incident: '10.2',
  audit: '9.2'
};

class DocumentClassifier {
  constructor() {
    this.rules = [
      { category: 'Policy', patterns: ['policy', 'policies'], pathPatterns: ['/policies/', '/ims/'], clause: '5.2' },
      { category: 'Risk Assessment', patterns: ['risk', 'hazard', 'jsa', 'swms'], pathPatterns: ['/risk/'], clause: '6.1' },
      { category: 'Incident Report', patterns: ['incident', 'accident', 'injury'], pathPatterns: ['/incidents/'], clause: '10.2' },
      { category: 'Training', patterns: ['training', 'competency', 'induction'], pathPatterns: ['/training/'], clause: '7.2' },
      { category: 'Audit', patterns: ['audit', 'inspection'], pathPatterns: ['/audits/'], clause: '9.2' },
      { category: 'Procedure', patterns: ['procedure', 'sop'], pathPatterns: ['/procedures/'], clause: '8.1' },
      { category: 'Safety Metrics', patterns: ['dashboard', 'kpi', 'metrics', 'report'], pathPatterns: ['/reports/'], clause: '9.1' }
    ];
  }

  // NEW: Check naming conventions first
  checkNamingConvention(filename) {
    for (const [category, patterns] of Object.entries(NAMING_CONVENTIONS)) {
      for (const pattern of patterns) {
        if (pattern.test(filename)) {
          return {
            category: this.mapCategoryName(category),
            confidence: 0.85, // High confidence for naming conventions
            clause: NAMING_CONVENTION_CLAUSES[category]
          };
        }
      }
    }
    return null;
  }

  // Map internal category names to display names
  mapCategoryName(internal) {
    const mapping = {
      'procedure': 'Procedure',
      'policy': 'Policy',
      'form': 'Form',
      'incident': 'Incident Report',
      'audit': 'Audit'
    };
    return mapping[internal] || internal;
  }

  classify(file) {
    const filename = file.filename;
    const filepath = file.filepath.toLowerCase();
    
    // STEP 1: Check naming conventions first (highest confidence)
    const namingMatch = this.checkNamingConvention(filename);
    if (namingMatch) {
      return {
        category: namingMatch.category,
        iso45001_clause: namingMatch.clause,
        confidence: namingMatch.confidence
      };
    }

    // STEP 2: Fall back to keyword matching (lower confidence)
    const filenameLower = filename.toLowerCase();
    let bestMatch = null;
    let highestScore = 0;

    for (const rule of this.rules) {
      let score = 0;

      for (const pattern of rule.patterns) {
        if (filenameLower.includes(pattern)) {
          score += 0.4;
          break;
        }
      }

      for (const pathPattern of rule.pathPatterns) {
        if (filepath.includes(pathPattern)) {
          score += 0.3;
          break;
        }
      }

      if (score > highestScore) {
        highestScore = score;
        bestMatch = rule;
      }
    }

    if (highestScore < 0.3) {
      return {
        category: 'Unclassified',
        iso45001_clause: null,
        confidence: 0
      };
    }

    return {
      category: bestMatch.category,
      iso45001_clause: bestMatch.clause,
      confidence: Math.min(highestScore, 0.70) // Cap keyword-based confidence lower
    };
  }

  classifyBatch(files, userCorrections = []) {
    return files.map(file => ({
      ...file,
      ...this.classify(file)
    }));
  }

  applyUserCorrection(file, newCategory) {
    const pattern = {
      filename_keywords: file.filename.toLowerCase().split(/[\s_-]+/).filter(p => p.length > 3),
      path_keywords: file.filepath.toLowerCase().split(/[/\\]/).filter(p => p.length > 3)
    };
    
    return {
      pattern: JSON.stringify(pattern),
      category: newCategory
    };
  }
}

export default DocumentClassifier;