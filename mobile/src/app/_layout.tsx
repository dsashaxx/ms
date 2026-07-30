import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />

      <Stack
        screenOptions={{
          headerStyle: {
            backgroundColor: '#fff5f8',
          },

          headerTintColor: '#382f33',

          headerTitleStyle: {
            fontWeight: '600',
          },

          headerShadowVisible: false,

          contentStyle: {
            backgroundColor: '#fff5f8',
          },
        }}
      >
        <Stack.Screen
          name="index"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="register"
          options={{
            title: 'Регистрация',
          }}
        />

        <Stack.Screen
          name="chats"
          options={{
            title: 'Чаты',
            headerBackVisible: false,
          }}
        />

        <Stack.Screen
          name="chat/[id]"
          options={{
            title: 'Сообщения',
          }}
        />

        <Stack.Screen
          name="create-group"
          options={{
            title: 'Новая группа',
          }}
        />

        <Stack.Screen
          name="group-members/[id]"
          options={{
            title: 'Участники группы',
          }}
        />
      </Stack>
    </>
  );
}