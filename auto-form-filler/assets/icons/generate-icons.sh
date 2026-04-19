#!/bin/bash
# Simple SVG icons as placeholders
# In production, replace with actual PNG icons

# Create a simple colored square as placeholder
convert -size 128x128 xc:#4a90d9 -fill white -gravity center \
  -pointsize 60 -annotate 0 "📝" assets/icons/icon128.png 2>/dev/null || \
echo "ImageMagick not available, creating text placeholder"

# If ImageMagick fails, create simple placeholder files
if [ ! -f assets/icons/icon128.png ]; then
  echo "Creating placeholder icon files..."
  echo "ICON_16" > assets/icons/icon16.png
  echo "ICON_48" > assets/icons/icon48.png  
  echo "ICON_128" > assets/icons/icon128.png
fi
