const fs = require('fs');
const path = require('path');

/**
 * Converts LivePerson Bot JSON export to CSV format
 * Processes all JSON files in input folder, outputs one CSV per JSON file
 */

class BotJsonToCsvConverter {
  constructor() {
    this.groupsMap = new Map();      // id -> group object (dialogs)
    this.messagesMap = new Map();    // id -> message object
    this.intentsMap = new Map();     // id -> intent object
  }

  /**
   * Build lookup maps for quick access
   */
  buildMaps(jsonData) {
    this.groupsMap.clear();
    this.messagesMap.clear();
    this.intentsMap.clear();

    // Build groups/dialogs map
    if (jsonData.groups) {
      jsonData.groups.forEach(group => {
        this.groupsMap.set(group.id, group);
      });
    }

    // Build conversation messages map
    if (jsonData.conversationMessage) {
      jsonData.conversationMessage.forEach(msg => {
        this.messagesMap.set(msg.id, msg);
      });
    }

    // Build intents map
    if (jsonData.associatedIntents) {
      jsonData.associatedIntents.forEach(intent => {
        this.intentsMap.set(intent.id, intent);
      });
    }
  }

  /**
   * Get dialog name from group UUID
   */
  getDialogName(groupId) {
    const group = this.groupsMap.get(groupId);
    return group ? group.name : 'Unknown Dialog';
  }

  /**
   * Get engagement name from message ID
   */
  getEngagementName(messageId) {
    if (!messageId) return 'No Next Engagement';
    const msg = this.messagesMap.get(messageId);
    return msg ? msg.name : 'No Next Engagement';
  }

  /**
   * Get previous engagement name
   */
  getPrevEngagement(prevMessageId) {
    if (!prevMessageId) return 'No Prev Engagement';
    const msg = this.messagesMap.get(prevMessageId);
    return msg ? msg.name : 'No Prev Engagement';
  }

  /**
   * Get next engagement name
   */
  getNextEngagement(nextMessageId) {
    if (!nextMessageId) return 'No Next Engagement';
    const msg = this.messagesMap.get(nextMessageId);
    return msg ? msg.name : 'No Next Engagement';
  }

  /**
   * Determine engagement type
   * Priority: interactionType > content.results.type > contentType
   */
  getEngagementType(message) {
    // First check interactionType as it's most reliable
    const interactionType = message.interactionType;

    // If interactionType exists and is not a generic type, use it
    if (interactionType && ['ESCALATION', 'DIALOG_STARTER', 'UNIVERSAL', 'TEXT'].includes(interactionType)) {
      // Special case: Check if it's a Dynamic/API type that's NOT an escalation
      if (message.content?.contentType === 'DYNAMIC' && interactionType !== 'ESCALATION') {
        return 'Dynamic';
      }
      return interactionType;
    }

    // Check content.results.type for additional context
    const resultsType = message.content?.results?.type;
    if (resultsType && ['ESCALATION', 'DIALOG_STARTER', 'UNIVERSAL'].includes(resultsType)) {
      return resultsType;
    }

    // Check for Dynamic (API) type
    if (message.content?.contentType === 'DYNAMIC') {
      return 'Dynamic';
    }

    return interactionType || 'TEXT';
  }

  /**
   * Extract engagement text based on type
   */
  getEngagementText(message, engagementType) {
    switch (engagementType) {
      case 'DIALOG_STARTER':
        return this.getDialogStarterText(message);

      case 'Dynamic':
        return 'N/A';

      case 'TEXT':
        return this.getTextContent(message);

      case 'UNIVERSAL':
      case 'ESCALATION':
        return 'Blank';

      default:
        return this.getTextContent(message) || 'Blank';
    }
  }

  /**
   * Get DIALOG_STARTER formatted text
   */
  getDialogStarterText(message) {
    const patterns = message.pattern || [];
    const patternText = patterns.length > 0 ? patterns.join(' ') : 'No Pattern';

    // Try to find associated intent
    let intentText = 'No Intent';

    // Check if there's intent information in responseMatches or elsewhere
    if (message.intentId) {
      const intent = this.intentsMap.get(message.intentId);
      if (intent) {
        intentText = intent.displayName || intent.name;
      }
    }

    // Format: "Pattern:  {pattern}\nIntent: {intent}" (note double space after Pattern:)
    return `Pattern:  ${patternText}\nIntent: ${intentText}`;
  }

  /**
   * Extract text content from message
   */
  getTextContent(message) {
    try {
      const tileData = message.content?.results?.tile?.tileData;
      if (tileData && tileData.length > 0) {
        const text = tileData[0].text;
        if (text && text !== 'BLANK_MESSAGE' && text.trim()) {
          return text;
        }
      }
    } catch (e) {
      // Ignore errors, return Blank
    }
    return 'Blank';
  }

  /**
   * Extract buttons from message
   */
  getButtons(message, engagementType) {
    if (engagementType === 'Dynamic') {
      return 'N/A';
    }

    try {
      const tileData = message.content?.results?.tile?.tileData;
      if (tileData && tileData.length > 0) {
        const buttons = tileData[0].buttons;
        if (buttons && buttons.length > 0) {
          // Format buttons - extract text/title from each button
          return buttons.map(btn => btn.text || btn.title || '').filter(b => b).join('; ');
        }

        // Check for universal widget buttons
        const universalWidget = tileData[0].universalWidget;
        if (universalWidget && universalWidget.leMessageJson) {
          try {
            const widgetData = JSON.parse(universalWidget.leMessageJson);
            if (widgetData.elements) {
              const btnTexts = widgetData.elements
                .filter(el => el.type === 'button')
                .map(el => el.title)
                .filter(t => t);
              if (btnTexts.length > 0) {
                return btnTexts.join('; ');
              }
            }
          } catch (e) {
            // JSON parse error, ignore
          }
        }
      }
    } catch (e) {
      // Ignore errors
    }
    return '';
  }

  /**
   * Get intent name for DIALOG_STARTER engagements
   */
  getIntentName(message, engagementType) {
    if (engagementType !== 'DIALOG_STARTER') {
      return '';
    }

    if (message.intentId) {
      const intent = this.intentsMap.get(message.intentId);
      if (intent) {
        return intent.name || intent.displayName || '';
      }
    }
    return '';
  }

  /**
   * Extract quick replies from message
   */
  getQuickReplies(message) {
    try {
      const tileData = message.content?.results?.tile?.tileData;
      if (tileData && tileData.length > 0) {
        const quickReplies = tileData[0].quickReplyList;
        if (quickReplies && quickReplies.length > 0) {
          // Extract text/title from each quick reply
          return quickReplies.map(qr => qr.text || qr.title || qr.label || '').filter(q => q).join('; ');
        }
      }
    } catch (e) {
      // Ignore errors
    }
    return '';
  }

  /**
   * Get integration/escalation details
   * - For ESCALATION: returns agentSkillId
   * - For Dynamic: returns responderName
   */
  getIntegrationName(message, engagementType) {
    try {
      // For Dynamic/API types, get responder name
      if (engagementType === 'Dynamic') {
        const responderName = message.content?.responderName;
        if (responderName) {
          return responderName;
        }
      }

      // For ESCALATION types, get agent skill ID
      if (engagementType === 'ESCALATION') {
        const tileData = message.content?.results?.tile?.tileData;
        if (tileData && tileData.length > 0) {
          const escalation = tileData[0].escalation;
          if (escalation && escalation.agentSkillId) {
            return escalation.agentSkillId;
          }
        }
      }
    } catch (e) {
      // Ignore errors
    }
    return '';
  }

  /**
   * Escape CSV field (handle commas, quotes, newlines)
   */
  escapeCSV(field) {
    if (field === null || field === undefined) {
      return '';
    }
    const str = String(field);
    // If field contains comma, newline, or double quote, wrap in quotes
    if (str.includes(',') || str.includes('\n') || str.includes('"') || str.includes('\r')) {
      // Escape double quotes by doubling them
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  /**
   * Convert single JSON to CSV rows
   */
  convertToCSV(jsonData) {
    this.buildMaps(jsonData);

    const headers = [
      'dialog_name',
      'engagement_name',
      'prev_engagement',
      'engagement_type',
      'engagement_text',
      'buttons',
      'next_engagement',
      'dialog_engagement_name',
      'intent_name',
      'quick_replies',
      'integration_name'
    ];

    const rows = [headers.join(',')];

    // Process each conversation message
    if (jsonData.conversationMessage) {
      for (const message of jsonData.conversationMessage) {
        const dialogName = this.getDialogName(message.group);
        const engagementName = message.name;
        const prevEngagement = this.getPrevEngagement(message.prevMessageId);
        const engagementType = this.getEngagementType(message);
        const engagementText = this.getEngagementText(message, engagementType);
        const buttons = this.getButtons(message, engagementType);
        const nextEngagement = this.getNextEngagement(message.nextMessageId);
        const dialogEngagementName = `${dialogName} / ${engagementName}`;
        const intentName = this.getIntentName(message, engagementType);
        const quickReplies = this.getQuickReplies(message);
        const integrationName = this.getIntegrationName(message, engagementType);

        const row = [
          this.escapeCSV(dialogName),
          this.escapeCSV(engagementName),
          this.escapeCSV(prevEngagement),
          this.escapeCSV(engagementType),
          this.escapeCSV(engagementText),
          this.escapeCSV(buttons),
          this.escapeCSV(nextEngagement),
          this.escapeCSV(dialogEngagementName),
          this.escapeCSV(intentName),
          this.escapeCSV(quickReplies),
          this.escapeCSV(integrationName)
        ];

        rows.push(row.join(','));
      }
    }

    return rows.join('\n');
  }

  /**
   * Process a single JSON file
   */
  processFile(inputPath, outputPath) {
    console.log(`Processing: ${inputPath}`);

    try {
      const jsonContent = fs.readFileSync(inputPath, 'utf-8');
      const jsonData = JSON.parse(jsonContent);

      const csvContent = this.convertToCSV(jsonData);

      fs.writeFileSync(outputPath, csvContent, 'utf-8');
      console.log(`  -> Output: ${outputPath}`);

      return true;
    } catch (error) {
      console.error(`  Error processing ${inputPath}: ${error.message}`);
      return false;
    }
  }

  /**
   * Process all JSON files in a folder
   */
  processFolder(inputFolder, outputFolder) {
    // Ensure output folder exists
    if (!fs.existsSync(outputFolder)) {
      fs.mkdirSync(outputFolder, { recursive: true });
    }

    // Get all JSON files
    const files = fs.readdirSync(inputFolder)
      .filter(file => file.toLowerCase().endsWith('.json'));

    if (files.length === 0) {
      console.log('No JSON files found in input folder.');
      return;
    }

    console.log(`Found ${files.length} JSON file(s) to process.\n`);

    let successCount = 0;
    let failCount = 0;

    for (const file of files) {
      const inputPath = path.join(inputFolder, file);
      const outputFileName = file.replace(/\.json$/i, '.csv');
      const outputPath = path.join(outputFolder, outputFileName);

      if (this.processFile(inputPath, outputPath)) {
        successCount++;
      } else {
        failCount++;
      }
    }

    console.log(`\nProcessing complete:`);
    console.log(`  Success: ${successCount}`);
    console.log(`  Failed: ${failCount}`);
  }
}

// Main execution
function main() {
  const args = process.argv.slice(2);

  let inputFolder = './input';
  let outputFolder = './output';

  // Parse command line arguments
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '-i' || args[i] === '--input') {
      inputFolder = args[i + 1];
      i++;
    } else if (args[i] === '-o' || args[i] === '--output') {
      outputFolder = args[i + 1];
      i++;
    } else if (args[i] === '-h' || args[i] === '--help') {
      console.log(`
LivePerson Bot JSON to CSV Converter

Usage: node jsonToCsv.js [options]

Options:
  -i, --input <folder>   Input folder containing JSON files (default: ./input)
  -o, --output <folder>  Output folder for CSV files (default: ./output)
  -h, --help             Show this help message

Examples:
  node jsonToCsv.js -i ./json_exports -o ./csv_output
  node jsonToCsv.js --input /path/to/jsons --output /path/to/csvs
      `);
      process.exit(0);
    }
  }

  // Validate input folder
  if (!fs.existsSync(inputFolder)) {
    console.error(`Error: Input folder '${inputFolder}' does not exist.`);
    console.log('\nTo get started:');
    console.log(`  1. Create the input folder: mkdir ${inputFolder}`);
    console.log(`  2. Place your JSON files in the folder`);
    console.log(`  3. Run the script again`);
    process.exit(1);
  }

  const converter = new BotJsonToCsvConverter();
  converter.processFolder(inputFolder, outputFolder);
}

// Run if executed directly
if (require.main === module) {
  main();
}

// Export for use as module
module.exports = { BotJsonToCsvConverter };
