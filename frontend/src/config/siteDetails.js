// Updatecontact details here
export const siteDetails = {
  contactName: 'Aditya Prajapati',
  phone: '+91 8624980871',
  email: 'adityaprajapati9137@gmail.com',
  address: 'Nallasopara',
  serviceArea: 'Mumbai',
  hours: '24x7',
  socials: {
    facebook: '',
    instagram: '',
    youtube: '',
    linkedin: '',
  },
}

// Public customer-support contacts for the AI assistant. These are not secrets.
export const assistantSupport = {
  phone: import.meta.env.VITE_SUPPORT_PHONE || '',
  whatsapp: import.meta.env.VITE_SUPPORT_WHATSAPP || '',
}
