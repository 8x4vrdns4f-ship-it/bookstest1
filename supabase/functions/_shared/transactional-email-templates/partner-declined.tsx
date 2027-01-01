/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Container, Head, Heading, Html, Preview, Text } from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'

interface Props {
  name?: string
}

const PartnerDeclinedEmail = ({ name }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>About your BookSuite partner application</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={h1}>Your partner application</Heading>
        <Text style={text}>
          {name ? `Hi ${name},` : 'Hi,'} thank you for applying. We won't be taking your application forward this time.
        </Text>
        <Text style={footer}>— The BookSuite team</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: PartnerDeclinedEmail,
  subject: 'Your BookSuite partner application',
  displayName: 'Partner application declined',
  previewData: { name: 'Sam' },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif' }
const container = { padding: '24px', maxWidth: '560px' }
const h1 = { fontSize: '24px', fontWeight: 'bold', color: '#0F172A', margin: '0 0 16px' }
const text = { fontSize: '14px', color: '#334155', lineHeight: '1.5', margin: '0 0 12px' }
const footer = { fontSize: '12px', color: '#94A3B8', margin: '24px 0 0' }
