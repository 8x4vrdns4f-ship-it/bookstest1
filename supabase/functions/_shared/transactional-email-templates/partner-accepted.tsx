/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Button, Container, Head, Heading, Html, Preview, Text } from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'

interface Props {
  name?: string
  code?: string
  demoDays?: number
}

const PartnerAcceptedEmail = ({ name, code, demoDays = 0 }: Props) => {
  // The link is always built on our own domain from a checked code.
  const link = code && /^[A-Z0-9]{4,12}$/.test(code) ? `https://booksuite.online/?ref=${code}` : null
  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>You're in the BookSuite partner programme</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>Welcome, you're in</Heading>
          <Text style={text}>{name ? `Hi ${name},` : 'Hi,'} your partner application has been accepted.</Text>
          {link ? <Text style={text}>Your link: <a href={link}>{link}</a></Text> : null}
          {demoDays > 0 ? <Text style={text}>Your free demo lasts {demoDays} days. No card needed.</Text> : null}
          <Text style={text}>The partner terms and brief are in your partner dashboard.</Text>
          <Button href="https://booksuite.online/partners/dashboard" style={button}>Open partner dashboard</Button>
          <Text style={footer}>— The BookSuite team</Text>
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: PartnerAcceptedEmail,
  subject: 'Welcome to the BookSuite partner programme',
  displayName: 'Partner application accepted',
  previewData: { name: 'Sam', code: 'SAMPLE7', demoDays: 60 },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif' }
const container = { padding: '24px', maxWidth: '560px' }
const h1 = { fontSize: '24px', fontWeight: 'bold', color: '#0F172A', margin: '0 0 16px' }
const text = { fontSize: '14px', color: '#334155', lineHeight: '1.5', margin: '0 0 12px' }
const button = { backgroundColor: '#1D4ED8', color: '#ffffff', borderRadius: '8px', padding: '12px 18px', fontSize: '14px', fontWeight: 'bold', textDecoration: 'none' }
const footer = { fontSize: '12px', color: '#94A3B8', margin: '24px 0 0' }
