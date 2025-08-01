FROM node:18

WORKDIR /app

COPY .env .
COPY package.json .
COPY tsconfig.json .

RUN npm install

COPY build/ build/

CMD ["node", "build/index.js"]
