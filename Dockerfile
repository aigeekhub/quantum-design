# Use a lightweight Node.js 20 image based on alpine linux
FROM node:20-alpine

# Set the working directory inside the container
WORKDIR /app

# Copy package files first to leverage Docker layer caching
COPY package*.json ./

# Install dependencies inside the container
RUN npm install

# Copy all source files from current workspace to working directory
COPY . .

# Expose port 3000 as configured in vite.config.ts
EXPOSE 3000

# Start Vite development server mapped to 0.0.0.0
CMD ["npm", "run", "dev"]
