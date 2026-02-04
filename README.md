# LivePerson Bot JSON to CSV Converter

A web-based tool to convert LivePerson Bot JSON exports to CSV format for easy analysis.

## Features

- **Drag & Drop** - Drop JSON files directly onto the upload area
- **Multiple Files** - Process several JSON files at once (1:1 mapping)
- **Instant Download** - Download converted CSVs immediately
- **No Server Required** - Everything runs in your browser
- **11 Data Columns** - Comprehensive extraction including intents and integrations

## Output Columns

| Column | Description |
|--------|-------------|
| dialog_name | Name of the dialog |
| engagement_name | Name of the engagement |
| prev_engagement | Previous engagement in flow |
| engagement_type | DIALOG_STARTER, TEXT, UNIVERSAL, ESCALATION, Dynamic |
| engagement_text | Text content of the engagement |
| buttons | Button labels |
| next_engagement | Next engagement in flow |
| dialog_engagement_name | Combined dialog/engagement name |
| intent_name | Associated intent (for DIALOG_STARTER) |
| quick_replies | Quick reply options |
| integration_name | Escalation skill or API responder |

## Usage

### Web UI
1. Open `public/index.html` in your browser
2. Drag JSON files onto the upload area OR click to browse
3. Click Download on each converted file

### Command Line
```bash
node jsonToCsv.js -i ./input -o ./output
```

## Deployment

This project is ready to deploy on Vercel:

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel
```

Or connect your GitHub repo to Vercel for automatic deployments.

## License

MIT
