import { readdirSync, statSync } from 'fs';
import { join, extname } from 'path';

// Exclusion filter function
function shouldExcludeFile(fileName, filePath, modifiedDate) {
  // Exclude Word/Office temp files
  if (fileName.startsWith('~$')) {
    return true;
  }
  
  // Exclude system files
  const systemFiles = ['.DS_Store', 'Thumbs.db', 'desktop.ini'];
  if (systemFiles.includes(fileName)) {
    return true;
  }
  
  // Exclude by file extension
  if (fileName.endsWith('.tmp')) {
    return true;
  }
  
  // Optional: Date cutoff (7 years)
  if (modifiedDate) {
    const cutoffDate = new Date();
    cutoffDate.setFullYear(cutoffDate.getFullYear() - 7);
    if (new Date(modifiedDate) < cutoffDate) {
      return true;
    }
  }
  
  return false;
}

class FileScanner {
  constructor() {
    this.supportedExtensions = ['.xlsx', '.xls', '.docx', '.doc', '.pdf'];
    this.safetyKeywords = [
      'safety', 'incident', 'accident', 'hazard', 'risk',
      'audit', 'inspection', 'training', 'compliance',
      'procedure', 'policy', 'swms', 'jsa'
    ];
  }

  async scan(targetPath, options = {}) {
    const { recursive = true, maxDepth = 10, excludePaths = ['archive', 'backup', 'temp'] } = options;
    const results = [];
    
    try {
      this._scanDirectory(targetPath, results, 0, maxDepth, excludePaths, recursive);
    } catch (error) {
      console.error(`Error scanning ${targetPath}:`, error.message);
    }

    return results;
  }

  _scanDirectory(dirPath, results, currentDepth, maxDepth, excludePaths, recursive) {
    if (currentDepth >= maxDepth) return;

    try {
      const entries = readdirSync(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = join(dirPath, entry.name);

        // Skip excluded paths/folders
        if (excludePaths.some(ex => entry.name.toLowerCase().includes(ex.toLowerCase()))) {
          continue;
        }

        if (entry.isDirectory() && recursive) {
          this._scanDirectory(fullPath, results, currentDepth + 1, maxDepth, excludePaths, recursive);
        } else if (entry.isFile()) {
          const ext = extname(entry.name).toLowerCase();
          
          if (this.supportedExtensions.includes(ext)) {
            try {
              const stats = statSync(fullPath);
              
              // NEW: Skip excluded files
              if (shouldExcludeFile(entry.name, fullPath, stats.mtime)) {
                continue;
              }
              
              results.push({
                filename: entry.name,
                filepath: fullPath,
                file_type: ext.substring(1),
                file_size: stats.size,
                last_modified: stats.mtime.toISOString(),
                is_safety_related: this._isSafetyRelated(fullPath, entry.name)
              });
            } catch (error) {
              console.error(`Error reading ${fullPath}:`, error.message);
            }
          }
        }
      }
    } catch (error) {
      console.error(`Error reading directory ${dirPath}:`, error.message);
    }
  }

  _isSafetyRelated(filepath, filename) {
    const pathLower = filepath.toLowerCase();
    const nameLower = filename.toLowerCase();
    
    return this.safetyKeywords.some(kw => 
      pathLower.includes(kw) || nameLower.includes(kw)
    );
  }

  getStats(files) {
    return {
      total: files.length,
      safetyRelated: files.filter(f => f.is_safety_related).length,
      totalSize: files.reduce((sum, f) => sum + f.file_size, 0)
    };
  }
}

export default FileScanner;