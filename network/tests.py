from django.contrib.auth.models import User
from django.test import TestCase

from .models import NetworkUser, Posts


class NetworkTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user("Ada", "ada@example.com", "long-password")
        NetworkUser.objects.create(username="Ada", profile="Engineer", image="https://example.com/a.jpg")

    def test_index_returns_page(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)

    def test_post_creation_requires_login(self):
        response = self.client.post("/posting_post/", {"post": "Hello"}, content_type="application/json")
        self.assertEqual(response.status_code, 302)

    def test_login_can_create_post(self):
        self.client.login(username="Ada", password="long-password")
        response = self.client.post(
            "/posting_post/",
            {"post": "Hello"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertTrue(Posts.objects.filter(poster="Ada", post="Hello").exists())
