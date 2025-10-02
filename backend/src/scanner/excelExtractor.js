import XLSX from 'xlsx';

class ExcelExtractor {
  constructor() {
    this.metricPatterns = {
      trifr: {
        keywords: ['trifr', 'trir', 'total recordable', 'recordable rate'],
        valueRange: [0, 50],
        type: 'TRIFR'
      },
      ltifr: {
        keywords: ['ltifr', 'lti rate', 'lost time', 'lt frequency'],
        valueRange: [0, 20],
        type: 'LTIFR'
      },
      incidents: {
        keywords: ['incidents', 'accidents', 'events', 'total events'],
        valueRange: [0, 1000],
        type: 'Incident Count'
      },
      near_miss: {
        keywords: ['near miss', 'close call', 'near hit'],
        valueRange: [0, 500],
        type: 'Near Miss Count'
      },
      training: {
        keywords: ['training', 'compliance', 'competency', 'certified'],
        valueRange: [0, 100],
        type: 'Training Compliance %'
      }
    };
  }

  async extractMetrics(filepath) {
    const metrics = [];

    try {
      const workbook = XLSX.readFile(filepath, { cellDates: true });

      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const sheetMetrics = this._searchSheet(sheet, sheetName);
        metrics.push(...sheetMetrics);
      }
    } catch (error) {
      console.error(`Error extracting from ${filepath}:`, error.message);
    }

    return metrics;
  }

  _searchSheet(sheet, sheetName) {
    const metrics = [];
    const range = XLSX.utils.decode_range(sheet['!ref'] || 'A1');

    // Convert sheet to array for easier searching
    const cells = [];
    for (let row = range.s.r; row <= range.e.r; row++) {
      for (let col = range.s.c; col <= range.e.c; col++) {
        const cellRef = XLSX.utils.encode_cell({ r: row, c: col });
        const cell = sheet[cellRef];
        if (cell) {
          cells.push({
            ref: cellRef,
            row: row,
            col: col,
            value: cell.v,
            type: cell.t
          });
        }
      }
    }

    // Search for each metric pattern
    for (const [metricKey, pattern] of Object.entries(this.metricPatterns)) {
      const found = this._findMetric(cells, pattern, sheetName);
      if (found) {
        metrics.push(found);
      }
    }

    return metrics;
  }

  _findMetric(cells, pattern, sheetName) {
    // Find cells with matching keywords
    for (const cell of cells) {
      if (cell.type !== 's') continue; // Only check string cells
      
      const cellValue = String(cell.value).toLowerCase();
      const matchedKeyword = pattern.keywords.find(kw => cellValue.includes(kw));
      
      if (matchedKeyword) {
        // Look for a number nearby (within 3 cells in any direction)
        const nearbyValue = this._findNearbyNumber(cells, cell, pattern.valueRange);
        
        if (nearbyValue) {
          return {
            metric_type: pattern.type,
            metric_value: nearbyValue.value,
            period_start: this._guessPeriod(cells, cell),
            period_end: null,
            source_sheet: sheetName,
            source_cell: nearbyValue.ref,
            confidence: this._calculateConfidence(cellValue, matchedKeyword, nearbyValue.value, pattern.valueRange)
          };
        }
      }
    }
    
    return null;
  }

  _findNearbyNumber(cells, referenceCell, valueRange) {
    const searchRadius = 3;
    
    // Search cells near the reference cell
    const nearbyCells = cells.filter(c => 
      c.type === 'n' && // Number type
      Math.abs(c.row - referenceCell.row) <= searchRadius &&
      Math.abs(c.col - referenceCell.col) <= searchRadius
    );

    // Find numbers within expected range
    const validValues = nearbyCells.filter(c => 
      c.value >= valueRange[0] && c.value <= valueRange[1]
    );

    if (validValues.length === 0) return null;

    // Prefer cells directly to the right or below
    const preferred = validValues.find(c => 
      (c.row === referenceCell.row && c.col === referenceCell.col + 1) ||
      (c.col === referenceCell.col && c.row === referenceCell.row + 1)
    );

    return preferred || validValues[0];
  }

  _guessPeriod(cells, referenceCell) {
    // Look for date-like cells nearby
    const searchRadius = 5;
    const nearbyCells = cells.filter(c => 
      Math.abs(c.row - referenceCell.row) <= searchRadius &&
      Math.abs(c.col - referenceCell.col) <= searchRadius
    );

    // Look for month/year patterns
    for (const cell of nearbyCells) {
      if (cell.type === 's') {
        const value = String(cell.value).toLowerCase();
        
        // Check for month names
        const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 
                       'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
        for (const month of months) {
          if (value.includes(month)) {
            // Try to find a year nearby
            const yearMatch = value.match(/20\d{2}/);
            if (yearMatch) {
              return `${yearMatch[0]}-${months.indexOf(month) + 1}-01`;
            }
          }
        }
        
        // Check for date patterns
        const dateMatch = value.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
        if (dateMatch) {
          return value;
        }
      }
    }

    return null;
  }

  _calculateConfidence(cellText, matchedKeyword, value, valueRange) {
    let confidence = 0.5; // Base confidence

    // Exact keyword match
    if (cellText === matchedKeyword) {
      confidence += 0.2;
    } else if (cellText.includes(matchedKeyword)) {
      confidence += 0.1;
    }

    // Value within expected range
    const midRange = (valueRange[0] + valueRange[1]) / 2;
    const rangeDiff = valueRange[1] - valueRange[0];
    const valueDistance = Math.abs(value - midRange);
    
    if (valueDistance < rangeDiff * 0.25) {
      confidence += 0.2; // Value near middle of range
    } else if (valueDistance < rangeDiff * 0.5) {
      confidence += 0.1; // Value in reasonable range
    }

    return Math.min(confidence, 0.95);
  }

  async extractTrainingRecords(filepath) {
    const records = [];

    try {
      const workbook = XLSX.readFile(filepath);
      
      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const data = XLSX.utils.sheet_to_json(sheet);
        
        // Look for training record patterns
        const headers = Object.keys(data[0] || {});
        const hasEmployeeName = headers.some(h => 
          h.toLowerCase().includes('employee') || 
          h.toLowerCase().includes('name')
        );
        const hasCourseName = headers.some(h => 
          h.toLowerCase().includes('course') || 
          h.toLowerCase().includes('training')
        );
        
        if (hasEmployeeName && hasCourseName) {
          // This looks like a training matrix
          for (const row of data) {
            const record = this._parseTrainingRow(row);
            if (record) {
              records.push(record);
            }
          }
        }
      }
    } catch (error) {
      console.error(`Error extracting training from ${filepath}:`, error.message);
    }

    return records;
  }

  _parseTrainingRow(row) {
    // Find employee name
    const nameField = Object.keys(row).find(k => 
      k.toLowerCase().includes('employee') || 
      k.toLowerCase().includes('name')
    );
    
    // Find course name
    const courseField = Object.keys(row).find(k => 
      k.toLowerCase().includes('course') || 
      k.toLowerCase().includes('training')
    );
    
    // Find dates
    const completedField = Object.keys(row).find(k => 
      k.toLowerCase().includes('completed') || 
      k.toLowerCase().includes('date')
    );
    
    const expiryField = Object.keys(row).find(k => 
      k.toLowerCase().includes('expiry') || 
      k.toLowerCase().includes('expires')
    );

    if (!nameField || !courseField) return null;

    const record = {
      employee_name: row[nameField],
      course_name: row[courseField],
      completed_date: completedField ? this._parseDate(row[completedField]) : null,
      expiry_date: expiryField ? this._parseDate(row[expiryField]) : null
    };

    // Calculate status
    if (record.expiry_date) {
      const daysUntil = this._daysBetween(new Date(), new Date(record.expiry_date));
      record.days_until_expiry = daysUntil;
      
      if (daysUntil < 0) {
        record.status = 'expired';
      } else if (daysUntil <= 30) {
        record.status = 'expiring_soon';
      } else {
        record.status = 'current';
      }
    }

    return record;
  }

  _parseDate(value) {
    if (!value) return null;
    
    try {
      const date = new Date(value);
      if (isNaN(date.getTime())) return null;
      return date.toISOString().split('T')[0];
    } catch {
      return null;
    }
  }

  _daysBetween(date1, date2) {
    const oneDay = 24 * 60 * 60 * 1000;
    return Math.round((date2 - date1) / oneDay);
  }
}

export default ExcelExtractor;