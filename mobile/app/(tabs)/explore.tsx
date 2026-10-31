
import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

const categories = [
  {
    title: 'Writing & Content',
    description: 'Create, rewrite, summarize and communicate.',
    icon: 'create-outline' as const,
    color: '#A78BFA',
    background: '#211C40',
  },
  {
    title: 'Programming',
    description: 'Build software, debug and understand code.',
    icon: 'code-slash-outline' as const,
    color: '#60A5FA',
    background: '#17283F',
  },
  {
    title: 'Research & Learning',
    description: 'Understand concepts and explore new ideas.',
    icon: 'book-outline' as const,
    color: '#34D399',
    background: '#15342D',
  },
  {
    title: 'Business & Productivity',
    description: 'Plan projects, analyze and work smarter.',
    icon: 'briefcase-outline' as const,
    color: '#FBBF24',
    background: '#382D16',
  },
  {
    title: 'Creative Thinking',
    description: 'Brainstorm, imagine and develop ideas.',
    icon: 'bulb-outline' as const,
    color: '#F472B6',
    background: '#391D32',
  },
  {
    title: 'Data & Analysis',
    description: 'Interpret information and solve problems.',
    icon: 'analytics-outline' as const,
    color: '#38BDF8',
    background: '#163044',
  },
];

export default function ExploreScreen() {
  const router = useRouter();

  const openChat = (prompt: string) => {
    router.push({
      pathname: '/',
      params: { prompt },
    });
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#090B10" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>XEDRION</Text>
            <Text style={styles.title}>Explore</Text>
          </View>

          <View style={styles.headerIcon}>
            <Ionicons name="compass-outline" size={25} color="#A99AFF" />
          </View>
        </View>

        {/* Featured section */}
        <TouchableOpacity
          style={styles.featured}
          activeOpacity={0.85}
          onPress={() => openChat('Help me explore the capabilities of Xedrion AI.')}
        >
          <View style={styles.featuredTop}>
            <View style={styles.featuredBadge}>
              <Ionicons name="sparkles" size={12} color="#C4B5FD" />
              <Text style={styles.featuredBadgeText}>YOUR AI COMPANION</Text>
            </View>

            <Ionicons name="arrow-up-right" size={21} color="#FFFFFF" />
          </View>

          <Text style={styles.featuredTitle}>
            One intelligence.
            {'\n'}Endless possibilitie
          </Text>

          <View style={styles.featuredButton}>
            <Text style={styles.featuredButtonText}>Start exploring</Text>
            <Ionicons name="arrow-forward" size={15} color="#FFFFFF" />
          </View>

          <View style={styles.decorativeCircle} />
          <View style={styles.decorativeCircleTwo} />
        </TouchableOpacity>

        {/* Categories */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>EXPLORE CAPABILITIES</Text>
            <Text style={styles.sectionSubtitle}>
              Find the right tool for your next idea.
            </Text>
          </View>
        </View>

        <View style={styles.grid}>
          {categories.map((item) => (
            <TouchableOpacity
              key={item.title}
              style={styles.categoryCard}
              activeOpacity={0.75}
              onPress={() =>
                openChat(`Help me with ${item.title.toLowerCase()}.`)
              }
            >
              <View
                style={[
                  styles.categoryIcon,
                  { backgroundColor: item.background },
                ]}
              >
                <Ionicons name={item.icon} size={22} color={item.color} />
              </View>

              <Text style={styles.categoryTitle}>{item.title}</Text>
              <Text style={styles.categoryDescription}>
                {item.description}
              </Text>

              <View style={styles.categoryArrow}>
                <Ionicons
                  name="arrow-forward"
                  size={15}
                  color="#777D8B"
                />
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Coming soon */}
        <View style={styles.comingSoon}>
          <View style={styles.comingSoonIcon}>
            <Ionicons name="rocket-outline" size={23} color="#A99AFF" />
          </View>

          <View style={styles.comingSoonContent}>
            <Text style={styles.comingSoonDescription}>
              Discover new AI-powered experiences as Xedrion grows
            </Text>
          </View>

          <View style={styles.comingSoonBadge}>
            <Text style={styles.comingSoonBadgeText}>SOON</Text>
          </View>
        </View>

        <Text style={styles.footer}>
          XEDRION AI
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090B10',
  },
  scrollContent: {
    paddingBottom: 30,
  },
  header: {
    paddingHorizontal: 22,
    paddingTop: 25,
    paddingBottom: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    color: '#A99AFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2.5,
    marginBottom: 9,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 29,
    fontWeight: '800',
  },
  subtitle: {
    color: '#858B9A',
    fontSize: 13,
    marginTop: 7,
  },
  headerIcon: {
    width: 47,
    height: 47,
    borderRadius: 15,
    backgroundColor: '#211C40',
    borderWidth: 1,
    borderColor: '#40366E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  featured: {
    marginHorizontal: 20,
    padding: 21,
    borderRadius: 21,
    backgroundColor: '#30245E',
    borderWidth: 1,
    borderColor: '#514184',
    overflow: 'hidden',
    minHeight: 250,
  },
  featuredTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  featuredBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#483879',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 20,
  },
  featuredBadgeText: {
    color: '#D8CEFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  featuredTitle: {
    color: '#FFFFFF',
    fontSize: 27,
    fontWeight: '800',
    lineHeight: 34,
    marginTop: 23,
  },
  featuredDescription: {
    color: '#D0C8EB',
    fontSize: 12,
    lineHeight: 19,
    maxWidth: 275,
    marginTop: 9,
  },
  featuredButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#7560EA',
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 11,
    marginTop: 19,
  },
  featuredButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  decorativeCircle: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    right: -65,
    bottom: -75,
  },
  decorativeCircleTwo: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    right: -40,
    bottom: -50,
  },
  sectionHeader: {
    paddingHorizontal: 21,
    marginTop: 30,
    marginBottom: 16,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  sectionSubtitle: {
    color: '#858B9A',
    fontSize: 11,
    marginTop: 6,
  },
  grid: {
    paddingHorizontal: 20,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  categoryCard: {
    width: '48%',
    flexGrow: 1,
    minHeight: 170,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#141720',
    borderWidth: 1,
    borderColor: '#272B37',
  },
  categoryIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 13,
  },
  categoryTitle: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  categoryDescription: {
    color: '#858B9A',
    fontSize: 10,
    lineHeight: 16,
    marginTop: 6,
    paddingRight: 4,
  },
  categoryArrow: {
    position: 'absolute',
    right: 12,
    bottom: 12,
  },
  comingSoon: {
    marginHorizontal: 20,
    marginTop: 25,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#141720',
    borderWidth: 1,
    borderColor: '#272B37',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  comingSoonIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: '#211C40',
    alignItems: 'center',
    justifyContent: 'center',
  },
  comingSoonContent: {
    flex: 1,
  },
  comingSoonTitle: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  comingSoonDescription: {
    color: '#858B9A',
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  comingSoonBadge: {
    backgroundColor: '#30245E',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
  },
  comingSoonBadgeText: {
    color: '#C4B5FD',
    fontSize: 8,
    fontWeight: '800',
  },
  footer: {
    color: '#555B69',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
    textAlign: 'center',
    marginTop: 28,
  },
});
